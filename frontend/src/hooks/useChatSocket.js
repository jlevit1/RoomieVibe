import { useEffect, useRef } from 'react';
import { Client } from '@stomp/stompjs';
import { API_URL } from '../services/api';

// The STOMP endpoint sits next to the API: http://host/api -> ws://host/ws, https -> wss.
const WS_URL = API_URL.replace(/^http/, 'ws').replace(/\/api$/, '') + '/ws';

export function useChatSocket(conversationId, onMessage) {
  const handlerRef = useRef(onMessage);
  handlerRef.current = onMessage;

  useEffect(() => {
    if (!conversationId) return undefined;

    const token = localStorage.getItem('token');
    const client = new Client({
      brokerURL: WS_URL,
      connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      reconnectDelay: 3000,
      onConnect: () => {
        client.subscribe(`/topic/conversations/${conversationId}`, (frame) => {
          try {
            handlerRef.current?.(JSON.parse(frame.body));
          } catch {
            // bo qua frame khong hop le
          }
        });
      },
    });

    client.activate();

    return () => {
      client.deactivate();
    };
  }, [conversationId]);
}
