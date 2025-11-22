import os
import socketio
import time
import json

SERVER_URL = os.getenv('SERVER_URL', 'http://localhost:8001')
TENANT_ID = os.getenv('TENANT_ID', '')
CHAT_ID = os.getenv('CHAT_ID', '')

sio = socketio.Client()

@sio.event
def connect():
    print(f"[listener] Connected to {SERVER_URL}")
    if TENANT_ID and CHAT_ID:
        sio.emit('subscribe', {'tenantId': TENANT_ID, 'chatIds': [CHAT_ID]})
        print(f"[listener] Subscribed to {TENANT_ID}:{CHAT_ID}")

@sio.event
def disconnect():
    print('[listener] Disconnected')

@sio.on('message:new')
def on_message(data):
    print('\n[listener] --- New message received ---')
    try:
        print(json.dumps(data, indent=2))
    except Exception:
        print(data)
    print('----------------------------------\n')

if __name__ == '__main__':
    try:
        sio.connect(SERVER_URL)
    except Exception as e:
        print('[listener] Connection failed:', e)
        raise SystemExit(1)

    try:
        # keep running
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print('[listener] Interrupted, disconnecting...')
        sio.disconnect()
