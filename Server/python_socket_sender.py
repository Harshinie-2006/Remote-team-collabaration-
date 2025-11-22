import os
import socketio
import time

SERVER_URL = os.getenv('SERVER_URL', 'http://localhost:8001')
TENANT_ID = os.getenv('TENANT_ID', '')
CHAT_ID = os.getenv('CHAT_ID', '')
CONTENT = os.getenv('CONTENT', 'Hello from python sender')

sio = socketio.Client()

if __name__ == '__main__':
    try:
        sio.connect(SERVER_URL)
    except Exception as e:
        print('Connection failed:', e)
        raise SystemExit(1)

    payload = {
        'tenantId': TENANT_ID,
        'chatId': CHAT_ID,
        'content': CONTENT,
        'user': {'name': 'AutoSender', 'initials': 'AS'}
    }

    try:
        sio.emit('message:send', payload)
        print('Emitted message:send:', payload)
    except Exception as e:
        print('Emit failed:', e)

    time.sleep(1)
    sio.disconnect()
