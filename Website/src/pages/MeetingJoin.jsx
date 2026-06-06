import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Video, Mic, MicOff, VideoOff } from 'lucide-react';
import apiService from '../services/apiService';
import './MeetingJoin.css';

export default function MeetingJoin() {
  const { roomName } = useParams();
  const [name, setName] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  const handleJoin = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setJoining(true);
    setError('');
    try {
      const { token, wsUrl } = await apiService.joinMeeting(roomName, name.trim());
      // Store token and redirect to the LiveKit room view
      sessionStorage.setItem('lk_token', token);
      sessionStorage.setItem('lk_ws', wsUrl);
      sessionStorage.setItem('lk_room', roomName);
      sessionStorage.setItem('lk_name', name.trim());
      window.location.href = `/meeting/${roomName}/room`;
    } catch (err) {
      setError('Unable to join — the meeting link may have expired.');
      setJoining(false);
    }
  };

  return (
    <div className="mj-page">
      <div className="mj-card">
        <div className="mj-icon"><Video size={32} /></div>
        <h1 className="mj-title">Join Meeting</h1>
        <p className="mj-sub">You've been invited to an Axymix video meeting.</p>

        <form className="mj-form" onSubmit={handleJoin}>
          <div className="mj-field">
            <label htmlFor="mj-name">Your Name</label>
            <input
              id="mj-name"
              type="text"
              className="mj-input"
              placeholder="Enter your name to join"
              value={name}
              onChange={e => setName(e.target.value)}
              required
              autoFocus
            />
          </div>

          {error && <p className="mj-error">{error}</p>}

          <button type="submit" className="mj-btn" disabled={joining || !name.trim()}>
            {joining ? 'Joining…' : 'Join Now'}
          </button>
        </form>

        <div className="mj-note">
          <Mic size={13} />
          <MicOff size={13} />
          <VideoOff size={13} />
          <span>You can control your mic and camera after joining.</span>
        </div>
      </div>
    </div>
  );
}
