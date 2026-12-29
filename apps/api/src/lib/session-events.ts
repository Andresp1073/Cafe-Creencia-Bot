type SessionEventListener = (sessionId: string) => void;

const listeners = new Set<SessionEventListener>();

export const sessionEvents = {
  subscribe(listener: SessionEventListener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  revoke(sessionId: string) {
    for (const listener of [...listeners]) {
      try {
        listener(sessionId);
      } catch {
        listeners.delete(listener);
      }
    }
  },
};
