"""
Simple Python Socket.IO client for the project's Socket.IO server.

Usage:
1. Install deps:
   pip install "python-socketio[client]" requests

2. Run:
   python python_socket_client.py

This client connects to the Socket.IO server at http://localhost:8001, optionally
subscribes to a tenant's chat rooms, prints incoming `message:new` events, and
can either emit a lightweight `message:send` event (server must implement handling)
or send messages via HTTP POST to `/api/messages` using `/http ` prefix.

Notes:
- The project's server currently emits `message:new` events; this client will
  receive and print them.
- Sending via HTTP (`/http <text>`) may require authentication depending on
  your server configuration (cookies / auth). Use it only if your API accepts
  unauthenticated requests for testing.
- If you want the Python client to fully send messages and have them saved and
  broadcast, I can add a `message:send` socket handler on the server that
  mirrors the `POST /api/messages` behaviour.
"""

import socketio
import threading
import requests
import json

SERVER_URL = 'http://localhost:8001'

sio = socketio.Client()

tenant_id = input("Tenant ID to subscribe (press Enter to skip): ").strip()
chat_id = input("Chat ID to subscribe (e.g. project-<id> or dm-<id>, press Enter to skip): ").strip()
chat_ids = [chat_id] if chat_id else []

@sio.event
def connect():
    print(f"Connected to {SERVER_URL}")
    if tenant_id and chat_ids:
        sio.emit('subscribe', {'tenantId': tenant_id, 'chatIds': chat_ids})
        print(f"Subscribed to tenant {tenant_id} rooms: {chat_ids}")

@sio.event
def disconnect():
    print('Disconnected from server')

@sio.on('message:new')
def on_message(data):
    print('\n--- New message received ---')
    try:
        print(json.dumps(data, indent=2))
    except Exception:
        print(data)
    print('---------------------------\n')


def send_loop():
    """Interactive send loop.

    Commands:
    - Type `/http <text>` to POST a message to `POST /api/messages` (saves via HTTP).
      Example: `/http Hello from Python client!`
    - Type any other text to emit a `message:send` socket event (server-side handler
      required to save/broadcast it).
    - Ctrl+C to exit.
    """
    while True:
        try:
            msg = input('You: ').strip()
        except (EOFError, KeyboardInterrupt):
            print('\nExiting send loop')
            try:
                sio.disconnect()
            except Exception:
                pass
            break

        if not msg:
            continue

        if msg.startswith('/http '):
            body = {
                'chatId': chat_id or '',
                'content': msg[6:],
                'user': {'name': 'PythonClient', 'initials': 'PY'}
            }
            try:
                r = requests.post(f"{SERVER_URL}/api/messages", json=body)
                print(f'HTTP POST status: {r.status_code} - {r.text}')
            except Exception as e:
                print('HTTP POST failed:', e)
        else:
            payload = {
                'tenantId': tenant_id or '',
                'chatId': chat_id or '',
                'content': msg,
                'user': {'name': 'PythonClient', 'initials': 'PY'}
            }
            try:
                # This emits an event the server may or may not handle.
                sio.emit('message:send', payload)
                print("Emitted 'message:send' (server must implement handler to save/broadcast)")
            except Exception as e:
                print('Emit failed:', e)


if __name__ == '__main__':
    try:
        sio.connect(SERVER_URL)
    except Exception as e:
        print('Connection failed:', e)
        raise SystemExit(1)

    t = threading.Thread(target=send_loop, daemon=True)
    t.start()

    try:
        sio.wait()
    except KeyboardInterrupt:
        print('Interrupted, disconnecting...')
        sio.disconnect()
