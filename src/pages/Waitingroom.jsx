import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import './WaitingRoom.css';

const API_BASE_URL = import.meta.env.REACT_APP_API_URL || 'http://localhost:8080/api/v1/lobby';
const SOCKET_URL = import.meta.env.REACT_APP_SOCKET_URL || 'http://localhost:8080';

function WaitingRoom() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const socketRef = useRef(null);
  const clientCountdownRef = useRef(null);
  const isJoiningRef = useRef(false);
  
  const [roomId, setRoomId] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [roomData, setRoomData] = useState(null);
  const [players, setPlayers] = useState([]);
  const [playersCount, setPlayersCount] = useState(0);
  const [prizeAmount, setPrizeAmount] = useState('0.00');
  const [countdown, setCountdown] = useState('--:--');
  const [countdownSeconds, setCountdownSeconds] = useState(0);
  const [maxCountdown, setMaxCountdown] = useState(3600);
  const [statusMessage, setStatusMessage] = useState(null);

  useEffect(() => {
    // Get data from URL parameters
    const urlRoomId = searchParams.get('roomId');
    const urlPlayerId = searchParams.get('playerId');

    if (!urlRoomId || !urlPlayerId) {
      alert('ບໍ່ພົບຂໍ້ມູນຫ້ອງ ກະລຸນາເລືອກຫ້ອງໃໝ່');
      navigate('/');
      return;
    }

    const parsedRoomId = parseInt(urlRoomId);
    const parsedPlayerId = parseInt(urlPlayerId);

    if (isNaN(parsedRoomId) || isNaN(parsedPlayerId)) {
      alert('ຂໍ້ມູນບໍ່ຖືກຕ້ອງ');
      navigate('/');
      return;
    }

    setRoomId(parsedRoomId);
    setPlayerId(parsedPlayerId);

    // Join room via API
    if (!isJoiningRef.current) {
      isJoiningRef.current = true;
      joinRoomAPI(parsedRoomId, parsedPlayerId);
    }

    // Cleanup
    return () => {
      console.log('🧹 WaitingRoom cleanup');
      
      // ✅ DON'T disconnect socket - let Gameplay use it
      // Socket will be disconnected when user leaves Gameplay
      if (window.gameSocket) {
        console.log('✅ Socket passed to Gameplay, NOT disconnecting');
      } else {
        console.log('🔌 No gameSocket found, disconnecting...');
        if (socketRef.current) {
          socketRef.current.disconnect();
        }
      }
      
      if (clientCountdownRef.current) {
        clearInterval(clientCountdownRef.current);
      }
    };
  }, [navigate, searchParams]);

  const joinRoomAPI = async (rId, pId) => {
    try {
      const response = await fetch(`${API_BASE_URL}/join-room`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          game_condition_id: rId,
          cus_id: pId,
          tel: null,
          profile_img: null,
          username: `Player_${pId}`
        })
      });

      const data = await response.json();

      if (data.status !== 200) {
        // If already in room, connect socket anyway
        if (data.status === 400 && data.message.includes('ແລ້ວ')) {
          console.log('⚠️ Already in room, connecting socket anyway...');
          showMessage('ທ່ານຢູ່ໃນຫ້ອງນີ້ແລ້ວ', 'info');
          await fetchRoomData(rId);
          connectSocket(rId, pId);
          return;
        }

        alert(data.message || 'ບໍ່ສາມາດເຂົ້າຮ່ວມຫ້ອງໄດ້');
        navigate('/');
        return;
      }

      console.log('Joined room:', data);
      showMessage('ເຂົ້າຮ່ວມຫ້ອງສຳເລັດ!', 'success');

      // Set room data from response
      if (data.data) {
        setRoomData({
          game_condition_id: data.data.game_condition_id,
          daily_start_time: data.data.daily_start_time,
          minimum_players: 2,
        });
        setPrizeAmount(data.data.prize_amount);
        setMaxCountdown(data.data.ttl);
      }

      // Connect socket after successful API join
      connectSocket(rId, pId);

    } catch (error) {
      console.error('Error joining room:', error);
      alert('ເກີດຂໍ້ຜິດພາດໃນການເຂົ້າຮ່ວມຫ້ອງ');
      navigate('/');
    }
  };

  const fetchRoomData = async (rId) => {
    try {
      const response = await fetch(`${API_BASE_URL}/view-available-games`);
      const data = await response.json();
      
      if (data.status === 200 && data.rooms) {
        const room = data.rooms.find(r => r.game_condition_id === rId);
        if (room) {
          setRoomData({
            game_condition_id: room.game_condition_id,
            daily_start_time: room.daily_start_time,
            minimum_players: room.minimum_players,
          });
          setPrizeAmount(parseFloat(room.prize_amount).toFixed(2));
          setMaxCountdown(room._ttl);
        }
      }
    } catch (error) {
      console.error('Error fetching room data:', error);
    }
  };

  const connectSocket = (rId, pId) => {
    socketRef.current = io(SOCKET_URL);

    socketRef.current.on('connect', () => {
      console.log('✅ Socket connected:', socketRef.current.id);
      
      socketRef.current.emit('join-room', {
        roomId: rId,
        playerId: pId
      });
    });

    socketRef.current.on('room-update', (data) => {
      console.log('Room update:', data);
      setPlayers(data.players || []);
      setPlayersCount(data.currentPlayers || 0);
      
      if (data.prize_amount) {
        setPrizeAmount(parseFloat(data.prize_amount).toFixed(2));
      }

      if (data.ttl && data.ttl > 0) {
        updateCountdownDisplay(data.ttl);
      }
    });

    socketRef.current.on('countdown-initialized', (data) => {
      console.log('✅ Countdown initialized:', data);
      setMaxCountdown(data.ttl);
      startClientCountdown(data.ttl);
      showMessage(data.message, 'info');
    });

    socketRef.current.on('realtime-countdown-start', (data) => {
      console.log('Real-time countdown started:', data);
      if (clientCountdownRef.current) {
        clearInterval(clientCountdownRef.current);
      }
      showMessage('ເກມຈະເລີ່ມໃນອີກບໍ່ກີ່ວິນາທີ!', 'success');
    });

    socketRef.current.on('countdown-tick', (data) => {
      updateCountdownDisplay(data.ttl);
    });

    socketRef.current.on('countdown-cancelled', (data) => {
      console.log('Countdown cancelled:', data.message);
      showMessage(data.message, 'error');
      if (clientCountdownRef.current) {
        clearInterval(clientCountdownRef.current);
      }
    });

    // ✅ แก้ไข: ใช้ชื่อตัวแปรให้ตรงกัน
    socketRef.current.on('round-start', (data) => {
      console.log('🎮 ===== GAME STARTING =====');
      console.log('📦 Round data:', data);
      console.log('   - roomId:', data.roomId);
      console.log('   - roundNumber:', data.roundNumber);
      console.log('   - question:', data.question);
      console.log('   - answers count:', data.answers?.length);
      
      // ✅ Encode game data เป็น URL parameter
      const encodedGameData = encodeURIComponent(JSON.stringify(data));
      console.log('📝 Encoded data length:', encodedGameData.length);
      
      console.log('🔌 Current socket ID:', socketRef.current?.id);
      console.log('🔌 Socket connected?', socketRef.current?.connected);
      
      console.log('🚀 Navigating to Gameplay...');
      console.log('   URL: /gameplay?roomId=' + rId + '&playerId=' + pId);
      
      // ✅ Store socket in window object to pass to Gameplay
      window.gameSocket = socketRef.current;
      
      // ✅ Navigate โดยไม่ส่ง socket object (เพื่อหลีกเลี่ยง DataCloneError)
      navigate(`/gameplay?roomId=${rId}&playerId=${pId}&gameData=${encodedGameData}`);
      
      console.log('✅ Navigate called - socket stored in window.gameSocket');
      console.log('================================\n');
    });

    socketRef.current.on('error', (data) => {
      console.error('Socket error:', data);
      showMessage(data.message, 'error');
    });

    socketRef.current.on('disconnect', () => {
      console.log('❌ Socket disconnected');
      showMessage('ການເຊື່ອມຕໍ່ຂາດຫາຍ', 'error');
    });
  };

  const startClientCountdown = (ttl) => {
    console.log(`🕐 Starting client countdown from ${ttl}s`);
    
    let remainingTime = ttl;
    updateCountdownDisplay(remainingTime);
    
    if (clientCountdownRef.current) {
      clearInterval(clientCountdownRef.current);
    }
    
    clientCountdownRef.current = setInterval(() => {
      remainingTime--;
      updateCountdownDisplay(remainingTime);
      
      if (remainingTime <= 0) {
        clearInterval(clientCountdownRef.current);
        console.log('⏰ Client countdown finished');
      }
    }, 1000);
  };

  const updateCountdownDisplay = (seconds) => {
    if (seconds < 0) seconds = 0;
    
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    const timeString = `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    
    setCountdown(timeString);
    setCountdownSeconds(seconds);
  };

  const handleLeaveRoom = async () => {
    if (!window.confirm('ທ່ານຕ້ອງການອອກຈາກຫ້ອງນີ້ຫຼືບໍ່?')) return;

    try {
      await fetch(`${API_BASE_URL}/leave-room`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          game_condition_id: roomId,
          cus_id: playerId
        })
      });

      if (socketRef.current) {
        socketRef.current.emit('leave-room', {
          roomId: roomId,
          playerId: playerId
        });
        socketRef.current.disconnect();
      }

      navigate('/');
    } catch (error) {
      console.error('Error leaving room:', error);
      navigate('/');
    }
  };

  const showMessage = (text, type = 'success') => {
    setStatusMessage({ text, type });
    setTimeout(() => setStatusMessage(null), 4000);
  };

  if (!roomData) {
    return (
      <div className="waiting-room">
        <div className="loading">
          <div className="loading-spinner"></div>
          <div>ກຳລັງໂຫຼດ...</div>
        </div>
      </div>
    );
  }

  const circumference = 691;
  const progress = maxCountdown > 0 ? (countdownSeconds / maxCountdown) * circumference : 0;

  return (
    <div className="waiting-room">
      {/* Background Effects */}
      <div className="background-waves">
        <div className="wave"></div>
        <div className="wave"></div>
        <div className="wave"></div>
      </div>

      <div className="container">
        <div className="waiting-card scale-in">
          {/* Header */}
          <div className="header">
            <div className="status-badge pulse">⏳ ກຳລັງລໍຖ້າຜູ້ຫຼິ້ນ</div>
            <h1>ຫ້ອງ #{roomData.game_condition_id}</h1>
            <p className="room-id">Player ID: {playerId}</p>
            <p className="room-id">ເຕຼຽມພ້ອມສຳຫຼັບການແຂ່ງຂັນ!</p>
          </div>

          {/* Countdown Circle */}
          <div className="countdown-section">
            <div className="countdown-circle">
              <svg className="countdown-svg" viewBox="0 0 250 250">
                <defs>
                  <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" style={{stopColor:'var(--accent-primary)', stopOpacity:1}} />
                    <stop offset="100%" style={{stopColor:'var(--accent-secondary)', stopOpacity:1}} />
                  </linearGradient>
                </defs>
                <circle className="countdown-circle-bg" cx="125" cy="125" r="110"></circle>
                <circle 
                  className="countdown-circle-progress" 
                  cx="125" 
                  cy="125" 
                  r="110" 
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference - progress}
                ></circle>
              </svg>
              <div className="countdown-text">
                <div className="countdown-time">{countdown}</div>
                <div className="countdown-label">ເຫຼືອເວລາ</div>
              </div>
            </div>
          </div>

          {/* Room Info */}
          <div className="room-info">
            <div className="info-box">
              <div className="info-icon">💰</div>
              <div className="info-label">ເງິນລາງວັນ</div>
              <div className="info-value highlight">{prizeAmount} ບາທ</div>
            </div>
            <div className="info-box">
              <div className="info-icon">👥</div>
              <div className="info-label">ຜູ້ຫຼິ້ນຂັ້ນຕ່ຳ</div>
              <div className="info-value">{roomData.minimum_players} ຄົນ</div>
            </div>
          </div>

          {/* Players List */}
          <div className="players-section">
            <div className="players-header">
              <h3 className="players-title">👥 ຜູ້ຫຼິ້ນໃນຫ້ອງ</h3>
              <span className="players-count">{playersCount} ຄົນ</span>
            </div>
            <div className="players-list">
              {players.map((pid, index) => (
                <div 
                  key={pid} 
                  className={`player-avatar ${pid == playerId ? 'me' : ''}`}
                  style={{ animationDelay: `${index * 0.1}s` }}
                  title={`Player ${pid}${pid == playerId ? ' (ທ່ານ)' : ''}`}
                >
                  P{String(pid).slice(-2)}
                </div>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="action-buttons">
            <button className="btn btn-leave" onClick={handleLeaveRoom}>
              🚪 ອອກຈາກຫ້ອງ
            </button>
          </div>
        </div>
      </div>

      {/* Status Message */}
      {statusMessage && (
        <div className={`status-message ${statusMessage.type}`}>
          {statusMessage.text}
        </div>
      )}
    </div>
  );
}

export default WaitingRoom;