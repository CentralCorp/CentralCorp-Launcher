//! Loopback-only HTTP IPC server for refreshing CentralCorp Auth-Guard v1 (`cc-ag-v1`)
//! tickets while the launcher remains open (`close_behavior != "close-launcher"`).
//!
//! Security properties:
//! - Binds strictly to `127.0.0.1:0` (ephemeral loopback port).
//! - Requires `Authorization: Bearer <ephemeral-random-uuid-token>` verified in constant time.
//! - Never logs tickets, IPC Bearer tokens, or upstream access tokens.
//! - Tokens are revoked when the corresponding Minecraft child process exits and the
//!   listener task is aborted when the launcher shuts down.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use minecraft_rust_core::auth_guard::{
    request_ticket, AuthGuardError, AuthGuardTicketRequest, HandoffTicketFile,
};
use serde_json::json;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::task::JoinHandle;

const MAX_HEADER_BYTES: usize = 16 * 1024;
const MAX_BODY_BYTES: usize = 4 * 1024;
const IO_TIMEOUT: Duration = Duration::from_secs(5);

/// In-memory session credentials authorizing ticket refreshes for a single launched game.
#[derive(Clone)]
pub struct AuthGuardIpcSession {
    pub provider: String,
    pub access_token: String,
    pub instance: String,
    pub ticket_url: String,
    pub launcher_version: String,
    pub binary_hash: String,
}

impl std::fmt::Debug for AuthGuardIpcSession {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("AuthGuardIpcSession")
            .field("provider", &self.provider)
            .field("access_token", &"[REDACTED]")
            .field("instance", &self.instance)
            .field("ticket_url", &self.ticket_url)
            .field("launcher_version", &self.launcher_version)
            .field("binary_hash", &self.binary_hash)
            .finish()
    }
}

/// Running loopback IPC refresh server bound to `127.0.0.1:<port>`.
pub struct AuthGuardIpcServer {
    port: u16,
    sessions: Arc<Mutex<HashMap<String, AuthGuardIpcSession>>>,
    task: JoinHandle<()>,
}

impl AuthGuardIpcServer {
    /// Starts a new loopback IPC server sharing the launcher's [`reqwest::Client`].
    pub async fn start(http: reqwest::Client) -> Result<Self, String> {
        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .map_err(|e| format!("Failed to bind Auth-Guard IPC listener: {e}"))?;
        let port = listener
            .local_addr()
            .map_err(|e| format!("Failed to read Auth-Guard IPC port: {e}"))?
            .port();

        let sessions: Arc<Mutex<HashMap<String, AuthGuardIpcSession>>> =
            Arc::new(Mutex::new(HashMap::new()));
        let sessions_clone = Arc::clone(&sessions);

        let task = tokio::spawn(async move {
            loop {
                let (stream, _) = match listener.accept().await {
                    Ok(pair) => pair,
                    Err(err) => {
                        tracing::debug!("Auth-Guard IPC accept error: {err}");
                        break;
                    }
                };

                let http_conn = http.clone();
                let sessions_conn = Arc::clone(&sessions_clone);
                tokio::spawn(async move {
                    let _ = handle_connection(stream, http_conn, sessions_conn).await;
                });
            }
        });

        Ok(Self {
            port,
            sessions,
            task,
        })
    }

    /// Returns the full loopback ticket endpoint URL (`http://127.0.0.1:<port>/ticket`).
    pub fn ticket_url(&self) -> String {
        format!("http://127.0.0.1:{}/ticket", self.port)
    }

    pub fn port(&self) -> u16 {
        self.port
    }

    /// Registers a Bearer token authorizing ticket refreshes for `session`.
    pub fn register_session(&self, token: String, session: AuthGuardIpcSession) {
        if let Ok(mut guard) = self.sessions.lock() {
            guard.insert(token, session);
        }
    }

    /// Revokes a Bearer token once its child Minecraft process exits.
    pub fn revoke_session(&self, token: &str) {
        if let Ok(mut guard) = self.sessions.lock() {
            guard.remove(token);
        }
    }

    /// Aborts the listener loop and clears all stored in-memory credentials.
    pub fn shutdown(&self) {
        self.task.abort();
        if let Ok(mut guard) = self.sessions.lock() {
            guard.clear();
        }
    }
}

impl Drop for AuthGuardIpcServer {
    fn drop(&mut self) {
        self.task.abort();
    }
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn lookup_session_constant_time(
    sessions: &Arc<Mutex<HashMap<String, AuthGuardIpcSession>>>,
    candidate: &str,
) -> Option<AuthGuardIpcSession> {
    let guard = sessions.lock().ok()?;
    let candidate_bytes = candidate.as_bytes();
    let mut matched: Option<AuthGuardIpcSession> = None;
    for (token, session) in guard.iter() {
        if constant_time_eq(token.as_bytes(), candidate_bytes) {
            matched = Some(session.clone());
        }
    }
    matched
}

async fn write_json_response(
    stream: &mut TcpStream,
    status_code: u16,
    reason: &str,
    body: &str,
) -> std::io::Result<()> {
    let resp = format!(
        "HTTP/1.1 {status_code} {reason}\r\n\
         Content-Type: application/json\r\n\
         Cache-Control: no-store\r\n\
         Content-Length: {}\r\n\
         Connection: close\r\n\r\n\
         {body}",
        body.len()
    );
    stream.write_all(resp.as_bytes()).await?;
    stream.flush().await
}

async fn handle_connection(
    mut stream: TcpStream,
    http: reqwest::Client,
    sessions: Arc<Mutex<HashMap<String, AuthGuardIpcSession>>>,
) -> std::io::Result<()> {
    let mut buf = Vec::with_capacity(2048);
    let mut chunk = [0u8; 1024];

    let header_end = loop {
        let read_res = tokio::time::timeout(IO_TIMEOUT, stream.read(&mut chunk)).await;
        let n = match read_res {
            Ok(Ok(0)) => return Ok(()),
            Ok(Ok(n)) => n,
            Ok(Err(_)) | Err(_) => return Ok(()),
        };
        buf.extend_from_slice(&chunk[..n]);
        if let Some(pos) = find_header_end(&buf) {
            break pos;
        }
        if buf.len() > MAX_HEADER_BYTES {
            let body = json!({"ok": false, "code": "bad_request", "message": "Headers too large"}).to_string();
            return write_json_response(&mut stream, 431, "Request Header Fields Too Large", &body).await;
        }
    };

    let header_text = String::from_utf8_lossy(&buf[..header_end]);
    let mut lines = header_text.split("\r\n");
    let request_line = lines.next().unwrap_or("");
    let mut req_parts = request_line.split_whitespace();
    let method = req_parts.next().unwrap_or("");
    let raw_target = req_parts.next().unwrap_or("");
    let path = raw_target.split('?').next().unwrap_or(raw_target);

    let mut auth_header: Option<String> = None;
    let mut content_length: usize = 0;

    for line in lines {
        if let Some((name, val)) = line.split_once(':') {
            let name_lower = name.trim().to_ascii_lowercase();
            let val_trimmed = val.trim();
            if name_lower == "authorization" {
                auth_header = Some(val_trimmed.to_string());
            } else if name_lower == "content-length" {
                content_length = val_trimmed.parse::<usize>().unwrap_or(0);
            }
        }
    }

    if content_length > MAX_BODY_BYTES {
        let body = json!({"ok": false, "code": "payload_too_large", "message": "Payload too large"}).to_string();
        return write_json_response(&mut stream, 413, "Payload Too Large", &body).await;
    }

    if path != "/ticket" {
        let body = json!({"ok": false, "code": "not_found", "message": "Not found"}).to_string();
        return write_json_response(&mut stream, 404, "Not Found", &body).await;
    }

    if method != "GET" && method != "POST" {
        let body = json!({"ok": false, "code": "method_not_allowed", "message": "Method not allowed"}).to_string();
        return write_json_response(&mut stream, 405, "Method Not Allowed", &body).await;
    }

    let bearer_token = auth_header.as_deref().and_then(|h| {
        let mut split = h.split_whitespace();
        let scheme = split.next()?;
        let token = split.next()?;
        if scheme.eq_ignore_ascii_case("bearer") && split.next().is_none() && !token.is_empty() {
            Some(token)
        } else {
            None
        }
    });

    let Some(token) = bearer_token else {
        let body = json!({"ok": false, "code": "unauthorized", "message": "Unauthorized"}).to_string();
        return write_json_response(&mut stream, 401, "Unauthorized", &body).await;
    };

    let Some(session) = lookup_session_constant_time(&sessions, token) else {
        let body = json!({"ok": false, "code": "unauthorized", "message": "Unauthorized"}).to_string();
        return write_json_response(&mut stream, 401, "Unauthorized", &body).await;
    };

    // Drain small request body if not already buffered
    let already_read_body = buf.len().saturating_sub(header_end + 4);
    if content_length > already_read_body {
        let mut remaining = content_length - already_read_body;
        let mut discard = [0u8; 512];
        while remaining > 0 {
            let to_read = remaining.min(discard.len());
            match tokio::time::timeout(IO_TIMEOUT, stream.read(&mut discard[..to_read])).await {
                Ok(Ok(0)) | Ok(Err(_)) | Err(_) => break,
                Ok(Ok(n)) => remaining -= n,
            }
        }
    }

    let ticket_req = AuthGuardTicketRequest {
        provider: session.provider,
        access_token: session.access_token,
        instance: session.instance,
        launcher_version: session.launcher_version.clone(),
        binary_hash: session.binary_hash.clone(),
    };

    match request_ticket(&http, &session.ticket_url, &ticket_req).await {
        Ok(resp) => {
            let handoff = HandoffTicketFile::from_response(
                &resp,
                session.launcher_version,
                session.binary_hash,
            );
            let body = serde_json::to_string(&handoff).unwrap_or_else(|_| "{}".to_string());
            write_json_response(&mut stream, 200, "OK", &body).await
        }
        Err(err) => {
            let (status, reason) = match &err {
                AuthGuardError::Api { status, .. } => {
                    (*status, http_reason(*status))
                }
                AuthGuardError::Network(_) => (502, "Bad Gateway"),
                AuthGuardError::InvalidTicket(_) => (502, "Bad Gateway"),
                AuthGuardError::Io(_) => (500, "Internal Server Error"),
            };
            let body = json!({
                "ok": false,
                "code": err.code(),
                "message": err.to_string(),
            })
            .to_string();
            write_json_response(&mut stream, status, reason, &body).await
        }
    }
}

fn find_header_end(buf: &[u8]) -> Option<usize> {
    buf.windows(4).position(|w| w == b"\r\n\r\n")
}

fn http_reason(status: u16) -> &'static str {
    match status {
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        426 => "Upgrade Required",
        429 => "Too Many Requests",
        500 => "Internal Server Error",
        502 => "Bad Gateway",
        503 => "Service Unavailable",
        _ => "Error",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    const VECTOR_TICKET: &str = "ccag1.eyJ2IjoxLCJraWQiOiIxNjVkOWJmMjhjMmM5NDFhIiwianRpIjoiMTExMTExMTEtMjIyMi00MzMzLTg0NDQtNTU1NTU1NTU1NTU1Iiwic3ViIjoiNTUwZTg0MDAtZTI5Yi00MWQ0LWE3MTYtNDQ2NjU1NDQwMDAwIiwibmFtZSI6IlJpcHRpYXoiLCJwcm92aWRlciI6Im1pY3Jvc29mdCIsImluc3RhbmNlIjoic3Vydml2YWwiLCJsdmVyIjoiMi41LjAiLCJiaGFzaCI6IiIsImlhdCI6MTc5ODQ5ODAwMCwiZXhwIjoxNzk4NDk4MDYwfQ.A_m_nxUz2ptbX79rRoaw0Ss7039idaQfXV7SxLWIPiqXDRTuepyhhPOKZ3foNHrMtB6GhsShzXieLB8QKsjQCA";

    async fn spawn_mock_ticket_server(
        status_line: &'static str,
        body: String,
    ) -> (String, JoinHandle<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let handle = tokio::spawn(async move {
            let (mut stream, _) = listener.accept().await.unwrap();
            let mut buf = vec![0u8; 4096];
            let n = stream.read(&mut buf).await.unwrap();
            let req = String::from_utf8_lossy(&buf[..n]).to_string();
            let resp = format!(
                "HTTP/1.1 {status_line}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            );
            stream.write_all(resp.as_bytes()).await.unwrap();
            stream.flush().await.unwrap();
            req
        });
        (format!("http://{addr}/utils/auth-guard/ticket"), handle)
    }

    #[tokio::test]
    async fn test_ipc_server_auth_routes_and_handoff_response() {
        let ok_body = json!({
            "ok": true,
            "ticket": VECTOR_TICKET,
            "jti": "11111111-2222-4333-8444-555555555555",
            "kid": "165d9bf28c2c941a",
            "uuid": "550e8400-e29b-41d4-a716-446655440000",
            "username": "Riptiaz",
            "provider": "microsoft",
            "instance": "survival",
            "expires_at": 1798498060
        })
        .to_string();

        let (upstream_url, upstream_handle) = spawn_mock_ticket_server("200 OK", ok_body).await;
        let client = reqwest::Client::new();
        let server = AuthGuardIpcServer::start(client.clone()).await.unwrap();

        let token = "550e8400-e29b-41d4-a716-446655440000".to_string();
        server.register_session(
            token.clone(),
            AuthGuardIpcSession {
                provider: "microsoft".to_string(),
                access_token: "upstream-secret-token".to_string(),
                instance: "survival".to_string(),
                ticket_url: upstream_url,
                launcher_version: "5.0.0-preview.21".to_string(),
                binary_hash: "abc123".to_string(),
            },
        );

        let url = server.ticket_url();

        // Missing auth -> 401
        let r = client.post(&url).send().await.unwrap();
        assert_eq!(r.status().as_u16(), 401);

        // Wrong token -> 401
        let r = client
            .post(&url)
            .bearer_auth("wrong-token")
            .send()
            .await
            .unwrap();
        assert_eq!(r.status().as_u16(), 401);

        // Wrong path -> 404
        let r = client
            .get(format!("http://127.0.0.1:{}/other", server.port()))
            .bearer_auth(&token)
            .send()
            .await
            .unwrap();
        assert_eq!(r.status().as_u16(), 404);

        // Wrong method -> 405
        let r = client
            .delete(&url)
            .bearer_auth(&token)
            .send()
            .await
            .unwrap();
        assert_eq!(r.status().as_u16(), 405);

        // Valid POST /ticket -> 200 ccag-handoff-v1 JSON
        let r = client
            .post(&url)
            .bearer_auth(&token)
            .send()
            .await
            .unwrap();
        assert_eq!(r.status().as_u16(), 200);
        let handoff: serde_json::Value = r.json().await.unwrap();
        assert_eq!(handoff["version"], 1);
        assert_eq!(handoff["ticket"], VECTOR_TICKET);
        assert_eq!(handoff["jti"], "11111111-2222-4333-8444-555555555555");
        assert_eq!(handoff["expires_at"], 1798498060);
        assert_eq!(handoff["instance"], "survival");
        assert_eq!(handoff["launcher_version"], "5.0.0-preview.21");
        assert_eq!(handoff["binary_hash"], "abc123");

        let upstream_req = upstream_handle.await.unwrap();
        assert!(upstream_req.contains("\"access_token\":\"upstream-secret-token\""));

        // Revoked token -> 401
        server.revoke_session(&token);
        let r = client
            .get(&url)
            .bearer_auth(&token)
            .send()
            .await
            .unwrap();
        assert_eq!(r.status().as_u16(), 401);

        server.shutdown();
    }

    #[tokio::test]
    async fn test_ipc_server_propagates_4xx_error() {
        let err_body = json!({
            "ok": false,
            "code": "account_banned",
            "message": "Account is banned"
        })
        .to_string();
        let (upstream_url, _upstream_handle) =
            spawn_mock_ticket_server("403 Forbidden", err_body).await;

        let client = reqwest::Client::new();
        let server = AuthGuardIpcServer::start(client.clone()).await.unwrap();
        let token = "11111111-2222-4333-8444-555555555555".to_string();
        server.register_session(
            token.clone(),
            AuthGuardIpcSession {
                provider: "azuriom".to_string(),
                access_token: "az-tok".to_string(),
                instance: "survival".to_string(),
                ticket_url: upstream_url,
                launcher_version: "5.0.0-preview.21".to_string(),
                binary_hash: "".to_string(),
            },
        );

        let r = client
            .get(server.ticket_url())
            .bearer_auth(&token)
            .send()
            .await
            .unwrap();
        assert_eq!(r.status().as_u16(), 403);
        let body: serde_json::Value = r.json().await.unwrap();
        assert_eq!(body["ok"], false);
        assert_eq!(body["code"], "account_banned");

        server.shutdown();
    }
}
