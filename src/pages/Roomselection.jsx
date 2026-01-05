import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './RoomSelection.css';

const API_BASE_URL = import.meta.env.REACT_APP_API_URL || 'http://localhost:8080/api/v1/lobby';

function RoomSelection() {
  const navigate = useNavigate();
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({ totalRooms: 0, totalPlayers: 0 });
  const [playerId, setPlayerId] = useState('');
  const [showPlayerIdModal, setShowPlayerIdModal] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState(null);

  useEffect(() => {
    loadRooms();
    createParticles();
  }, []);

  const createParticles = () => {
    const particles = document.getElementById('particles');
    if (!particles) return;
    
    const particleCount = 30;
    
    for (let i = 0; i < particleCount; i++) {
      const particle = document.createElement('div');
      particle.className = 'particle';
      particle.style.left = Math.random() * 100 + '%';
      particle.style.top = Math.random() * 100 + '%';
      particle.style.animationDelay = Math.random() * 20 + 's';
      particle.style.animationDuration = (15 + Math.random() * 10) + 's';
      particles.appendChild(particle);
    }
  };

  const loadRooms = async () => {
    setLoading(true);
    
    try {
      const response = await fetch(`${API_BASE_URL}/view-available-games`);
      const data = await response.json();

      if (data.status === 200 && data.rooms && data.rooms.length > 0) {
        const sortedRooms = data.rooms.sort((a, b) => a._ttl - b._ttl);
        setRooms(sortedRooms);
        
        const totalPlayers = sortedRooms.reduce((sum, room) => sum + room.current_players, 0);
        setStats({
          totalRooms: data.total,
          totalPlayers
        });
      } else {
        setRooms([]);
        setStats({ totalRooms: 0, totalPlayers: 0 });
      }
    } catch (error) {
      console.error('Error loading rooms:', error);
      setRooms([]);
    } finally {
      setLoading(false);
    }
  };

  const formatTimeRemaining = (seconds) => {
    if (seconds <= 0) return 'ກຳລັງເລີ່ມ...';
    
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    
    if (hours > 0) {
      return `${hours}ຊມ ${minutes}ນາທີ`;
    } else if (minutes > 0) {
      return `${minutes}ນາທີ ${secs}ວິນາທີ`;
    } else {
      return `${secs}ວິນາທີ`;
    }
  };

  const handleRoomClick = (room) => {
    const isFull = room.maximum_players && room.current_players >= room.maximum_players;
    if (isFull) return;

    setSelectedRoom(room);
    setShowPlayerIdModal(true);
  };

  const handlePlayerIdSubmit = (e) => {
    e.preventDefault();
    
    if (!playerId || playerId.trim() === '') {
      alert('ກະລຸນາໃສ່ Player ID');
      return;
    }

    const pid = parseInt(playerId.trim());
    if (isNaN(pid)) {
      alert('Player ID ຕ້ອງເປັນຕົວເລກ');
      return;
    }

    // Navigate with URL parameters
    navigate(`/waiting?roomId=${selectedRoom.game_condition_id}&playerId=${pid}`);
  };

  const closeModal = () => {
    setShowPlayerIdModal(false);
    setSelectedRoom(null);
    setPlayerId('');
  };

  return (
    <div className="room-selection">
      {/* Background Effects */}
      <div className="background-gradient"></div>
      <div className="particles" id="particles"></div>

      <div className="container">
        {/* Header */}
        <div className="header slide-down">
          <h1 className="glow">🎮 Q&A CHALLENGE</h1>
          <p>ເລືອກຫ້ອງເກມທີ່ທ່ານຕ້ອງການເຂົ້າຮ່ວມ</p>
        </div>

        {/* Controls */}
        <div className="controls fade-in">
          <button 
            className="btn btn-refresh" 
            onClick={loadRooms}
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="loading-spinner"></span>
                <span>ກຳລັງໂຫຼດ...</span>
              </>
            ) : (
              <>
                🔄 ຣີເຟຣຊຂ້ອມູນ
              </>
            )}
          </button>
        </div>

        {/* Stats Bar */}
        {rooms.length > 0 && (
          <div className="stats-bar fade-in">
            <div className="stat-item">
              <div className="stat-label">ຫ້ອງທີ່ເປີດ</div>
              <div className="stat-value">{stats.totalRooms}</div>
            </div>
            <div className="stat-item">
              <div className="stat-label">ຜູ້ຫຼີ້ນທັງໝົດ</div>
              <div className="stat-value">{stats.totalPlayers}</div>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="loading">
            <div className="loading-spinner"></div>
            <div>ກຳລັງໂຫຼດຂ້ອມູນຫ້ອງເກມ...</div>
          </div>
        )}

        {/* Rooms Grid */}
        {!loading && rooms.length > 0 && (
          <div className="rooms-grid">
            {rooms.map((room, index) => {
              const isFull = room.maximum_players && room.current_players >= room.maximum_players;
              const playerPercentage = room.maximum_players 
                ? (room.current_players / room.maximum_players) * 100 
                : (room.current_players / room.minimum_players) * 100;

              return (
                <div
                  key={room.game_condition_id}
                  className={`room-card ${isFull ? 'full' : ''}`}
                  onClick={() => handleRoomClick(room)}
                  style={{ animationDelay: `${index * 0.1}s` }}
                >
                  <div className="countdown-badge">
                    ⏰ {formatTimeRemaining(room._ttl)}
                  </div>
                  
                  <div className="room-header">
                    <div className="room-id">#{room.game_condition_id}</div>
                    <div className={`room-type ${room.room_code ? 'private' : 'public'}`}>
                      {room.room_code ? '🔒 Private' : '🌍 Public'}
                    </div>
                  </div>

                  <div className="room-info">
                    {room.room_code && (
                      <div className="info-row">
                        <span className="info-label">🔑 Room Code</span>
                        <span className="info-value">{room.room_code}</span>
                      </div>
                    )}

                    <div className="info-row">
                      <span className="info-label">💰 ເງິນລາງວັນ</span>
                      <span className="info-value highlight">
                        {parseFloat(room.prize_amount).toFixed(2)} ບາທ
                      </span>
                    </div>

                    <div className="info-row">
                      <span className="info-label">⏱️ ເລີ່ມເກມ</span>
                      <span className="info-value">{room.daily_start_time}</span>
                    </div>

                    <div className="info-row">
                      <span className="info-label">👥 ຜູ້ຫຼີ້ນຂັ້ນຕ່ຳ</span>
                      <span className="info-value">{room.minimum_players} ຄົນ</span>
                    </div>
                  </div>

                  <div className="players-progress">
                    <div className="progress-header">
                      <span>ຜູ້ຫຼີ້ນປັດຈຸບັນ</span>
                      <span className="progress-count">
                        {room.current_players}
                        {room.maximum_players ? `/${room.maximum_players}` : ''} ຄົນ
                      </span>
                    </div>
                    <div className="progress-bar">
                      <div 
                        className="progress-fill" 
                        style={{ width: `${Math.min(playerPercentage, 100)}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Empty State */}
        {!loading && rooms.length === 0 && (
          <div className="empty-state fade-in">
            <div className="empty-icon">🎯</div>
            <h3>ຍັງບໍ່ມີຫ້ອງເກມທີ່ເປີດໃນຂະນະນີ້</h3>
            <p>ກະລຸນາລໍຖ້າສັກຄູ່ຫຼືລອງຣີເຟຣຊໃໝ່</p>
          </div>
        )}
      </div>

      {/* Player ID Modal */}
      {showPlayerIdModal && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2>ເຂົ້າຮ່ວມຫ້ອງ #{selectedRoom?.game_condition_id}</h2>
            <form onSubmit={handlePlayerIdSubmit}>
              <div className="form-group">
                <label>Player ID:</label>
                <input
                  type="text"
                  value={playerId}
                  onChange={(e) => setPlayerId(e.target.value)}
                  placeholder="ໃສ່ Player ID ຂອງທ່ານ"
                  autoFocus
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-cancel" onClick={closeModal}>
                  ຍົກເລີກ
                </button>
                <button type="submit" className="btn btn-primary">
                  ເຂົ້າຮ່ວມ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default RoomSelection;