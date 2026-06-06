import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { LiveKitRoom, VideoConference } from '@livekit/components-react';
import '@livekit/components-styles';
import './MeetingRoom.css';

export default function MeetingRoom() {
  const { roomName } = useParams();
  const navigate = useNavigate();
  const [creds, setCreds] = useState(null);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem('lk_token');
    const wsUrl = sessionStorage.getItem('lk_ws');
    const room  = sessionStorage.getItem('lk_room');

    if (!token || !wsUrl || room !== roomName) {
      navigate(`/meeting/${roomName}`, { replace: true });
      return;
    }
    setCreds({ token, wsUrl });
  }, [roomName, navigate]);

  const handleDisconnected = () => {
    sessionStorage.removeItem('lk_token');
    sessionStorage.removeItem('lk_ws');
    sessionStorage.removeItem('lk_room');
    sessionStorage.removeItem('lk_name');
    setEnded(true);
  };

  if (ended) {
    return (
      <div className="mr-ended">
        <div className="mr-ended-card">
          <h2>You've left the meeting</h2>
          <p>The call has ended. You can close this tab.</p>
          <button className="mr-close-btn" onClick={() => window.close()}>Close Tab</button>
        </div>
      </div>
    );
  }

  if (!creds) return null;

  return (
    <div className="mr-room" data-lk-theme="default">
      <LiveKitRoom
        token={creds.token}
        serverUrl={creds.wsUrl}
        connect
        video
        audio
        onDisconnected={handleDisconnected}
        style={{ height: '100vh' }}
      >
        <VideoConference />
      </LiveKitRoom>
    </div>
  );
}
