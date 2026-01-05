import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { io } from 'socket.io-client';
import './Gameplay.css';

const SOCKET_URL = import.meta.env.REACT_APP_SOCKET_URL || 'http://localhost:8080';

function Gameplay() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const socketRef = useRef(null);
  const timerRef = useRef(null);

  const [roomId, setRoomId] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [gameData, setGameData] = useState(null);
  const [currentRound, setCurrentRound] = useState(null);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [timer, setTimer] = useState(30);
  const [playersAlive, setPlayersAlive] = useState(0);
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState(null);
  const [gameOver, setGameOver] = useState(false);
  const [gameOverData, setGameOverData] = useState(null);
  const [isEliminated, setIsEliminated] = useState(false);

  useEffect(() => {
    const urlRoomId = searchParams.get('roomId');
    const urlPlayerId = searchParams.get('playerId');
    const urlGameData = searchParams.get('gameData');

    if (!urlRoomId || !urlPlayerId || !urlGameData) {
      alert('ບໍ່ພົບຂໍ້ມູນເກມ');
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

    try {
      const game = JSON.parse(decodeURIComponent(urlGameData));
      console.log(`🎮 Starting Round ${game.roundNumber}`);
      
      setRoomId(parsedRoomId);
      setPlayerId(parsedPlayerId);
      setGameData(game);
      setCurrentRound(game);
      setPlayersAlive(game.activePlayers);

      startTimer(game.roundDuration);

      // ✅ Try to use existing socket from WaitingRoom first
      if (window.gameSocket && window.gameSocket.connected) {
        console.log('✅ Using existing socket from WaitingRoom:', window.gameSocket.id);
        socketRef.current = window.gameSocket;
        delete window.gameSocket; // Clean up
        setupSocketListeners();
      } else {
        console.log('🔌 No existing socket, creating new one');
        connectSocket(parsedRoomId, parsedPlayerId);
      }
    } catch (error) {
      console.error('❌ Error:', error.message);
      alert('ຂໍ້ມູນເກມບໍ່ຖືກຕ້ອງ');
      navigate('/');
    }

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [navigate, searchParams]);

  const setupSocketListeners = () => {
    console.log('🔧 Setting up socket listeners...');
    
    // Remove ALL old listeners first
    socketRef.current.removeAllListeners('round-start');
    socketRef.current.removeAllListeners('round-end');
    socketRef.current.removeAllListeners('game-over');
    socketRef.current.removeAllListeners('player-disconnected');
    socketRef.current.removeAllListeners('you-are-eliminated');

    socketRef.current.on('round-start', (data) => {
      console.log(`\n🎮 ===== ROUND ${data.roundNumber} START =====`);
      console.log(`   Socket: ${socketRef.current?.id}`);
      console.log(`   Question: ${data.question}`);
      console.log(`   Answers: ${data.answers?.length}`);
      console.log(`   Duration: ${data.roundDuration}s`);
      
      if (!data.answers || !Array.isArray(data.answers) || data.answers.length === 0) {
        console.error('❌ No answers in round-start!');
        return;
      }
      
      const transformedAnswers = data.answers.map((ans, idx) => ({
        position: idx + 1,
        text: ans.answer_text || ans.text || `Answer ${idx + 1}`,
        image: ans.answer_image || ans.image || null,
        answerId: ans.answer_id || ans.answerId
      }));
      
      const newRoundData = {
        ...data,
        answers: transformedAnswers
      };
      
      setIsEliminated(false);
      setShowResults(false);
      setResultsData(null);
      
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      
      setSelectedAnswer(null);
      setGameData(newRoundData);
      setCurrentRound(newRoundData);
      setPlayersAlive(data.activePlayers);
      
      startTimer(data.roundDuration);
      
      console.log(`✅ Round ${data.roundNumber} ready\n`);
    });

    socketRef.current.on('round-end', (data) => {
      console.log(`\n🏁 ===== ROUND ${data.roundNumber} END =====`);
      console.log(`   Safe Answer: ${data.safeAnswerId}`);
      console.log(`   Eliminated: ${data.eliminatedPlayers?.length || 0} players`);
      console.log(`   Remaining: ${data.remainingPlayers} players`);
      
      if (!data.safeAnswerId) {
        console.error('❌ No safeAnswerId!');
      }
      
      if (!Array.isArray(data.eliminatedPlayers)) {
        data.eliminatedPlayers = [];
      }
      
      showRoundResults(data);
    });

    socketRef.current.on('game-over', (data) => {
      console.log(`\n🏆 ===== GAME OVER =====`);
      console.log(`   Winner: ${data.winnerId}`);
      console.log(`   Prize: ${data.prizeAmount}`);
      handleGameOver(data);
    });

    socketRef.current.on('player-disconnected', (data) => {
      console.log(`👋 Player disconnected, remaining: ${data.remainingPlayers}`);
      setPlayersAlive(data.remainingPlayers);
    });

    socketRef.current.on('you-are-eliminated', (data) => {
      console.log(`\n💔 ===== YOU ARE ELIMINATED =====`);
      console.log(`   Message: ${data.message}`);
      console.log(`   Final Round: ${data.finalRound}`);
      
      setIsEliminated(true);
      
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    });

    // ✅ Handle error event explicitly
    socketRef.current.on('error', (data) => {
      console.error(`\n❌ ===== ERROR EVENT =====`);
      console.error(`   Message: ${data.message || 'Unknown error'}`);
      console.error(`   Data:`, data);
      console.error(`========================\n`);
    });
  };

  const connectSocket = (rId, pId) => {
    console.log(`🔌 Connecting socket for Room ${rId}, Player ${pId}`);
    
    // Prevent multiple socket connections
    if (socketRef.current && socketRef.current.connected) {
      console.log('⚠️ Socket already connected, skipping...');
      return;
    }
    
    socketRef.current = io(SOCKET_URL, {
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 5
    });

    // ✅ Log ALL events received (for debugging)
    socketRef.current.onAny((eventName, ...args) => {
      console.log(`📨 Event received: "${eventName}"`, args);
      
      // Show error details
      if (eventName === 'error') {
        console.error('❌ ERROR EVENT DETAILS:', JSON.stringify(args, null, 2));
      }
    });

    socketRef.current.on('connect', () => {
      console.log(`✅ Socket connected: ${socketRef.current.id}`);
      
      socketRef.current.emit('join-room', {
        roomId: rId,
        playerId: pId
      });
      
      console.log(`📤 Joined room ${rId} as player ${pId}\n`);
    });

    socketRef.current.on('disconnect', (reason) => {
      console.log(`❌ Socket disconnected: ${reason}\n`);
    });

    socketRef.current.on('reconnect', (attemptNumber) => {
      console.log(`🔄 Reconnected (attempt ${attemptNumber})`);
      
      socketRef.current.emit('join-room', {
        roomId: rId,
        playerId: pId
      });
    });

    socketRef.current.on('connect_error', (error) => {
      console.error(`❌ Connection error: ${error.message}`);
    });

    setupSocketListeners();
  };

  const startTimer = (duration) => {
    if (timerRef.current) clearInterval(timerRef.current);

    let remaining = duration;
    setTimer(remaining);

    timerRef.current = setInterval(() => {
      remaining--;
      setTimer(remaining);

      if (remaining <= 0) {
        clearInterval(timerRef.current);
      }
    }, 1000);
  };

  const handleAnswerSelect = (answer) => {
    if (selectedAnswer !== null) {
      return;
    }

    if (timer <= 0) {
      console.warn('⏰ Time is up!');
      return;
    }

    if (!answer || !answer.position) {
      console.error('❌ Invalid answer:', answer);
      return;
    }

    const answerIdToSend = answer.answerId || answer.answer_id;
    if (!answerIdToSend) {
      console.error('❌ No answerId:', answer);
      return;
    }

    setSelectedAnswer(answer.position);
    console.log(`✅ Selected answer ${answer.position} (ID: ${answerIdToSend})`);
    
    if (socketRef.current && currentRound) {
      const payload = {
        roomId,
        roundNumber: currentRound.roundNumber,
        playerId,
        answerId: answerIdToSend,
        answerPosition: answer.position
      };
      
      socketRef.current.emit('submit-answer', payload);
      console.log(`📤 Answer submitted\n`);
    }
  };

  const showRoundResults = (data) => {
    if (timerRef.current) clearInterval(timerRef.current);

    let eliminatedArray = [];
    if (Array.isArray(data.eliminatedPlayers)) {
      eliminatedArray = data.eliminatedPlayers;
    } else if (data.eliminatedPlayers) {
      eliminatedArray = [data.eliminatedPlayers];
    }
    
    const playerEliminated = eliminatedArray.some(id => 
      String(id) === String(playerId) || Number(id) === Number(playerId)
    );
    
    let safePosition = null;
    if (currentRound && currentRound.answers && Array.isArray(currentRound.answers)) {
      const safeAnswer = currentRound.answers.find(ans => {
        const ansId = ans.answerId || ans.answer_id;
        return String(ansId) === String(data.safeAnswerId) || 
               Number(ansId) === Number(data.safeAnswerId);
      });
      
      if (safeAnswer) {
        safePosition = safeAnswer.position;
      }
    }
    
    if (playerEliminated) {
      console.log(`😢 You were eliminated`);
      setIsEliminated(true);
    } else {
      console.log(`✅ You survived! Waiting for next round...`);
    }
    
    setResultsData({
      isSafe: !playerEliminated,
      safePosition: safePosition,
      safeAnswerId: data.safeAnswerId,
      remainingPlayers: data.remainingPlayers,
      eliminatedPlayers: eliminatedArray,
      isEliminated: playerEliminated
    });
    setShowResults(true);
    setPlayersAlive(data.remainingPlayers);

    const hideDelay = playerEliminated ? 10000 : 3000;
    
    setTimeout(() => {
      console.log(`👁️ Hiding results (eliminated: ${playerEliminated})\n`);
      setShowResults(false);
    }, hideDelay);
  };

  const handleGameOver = (data) => {
    console.log(`🏆 Game Over - Winner: ${data.winnerId}\n`);
    
    if (timerRef.current) clearInterval(timerRef.current);

    setGameOverData(data);
    setGameOver(true);
  };

  const handleGoHome = () => {
    navigate('/');
  };

  if (!currentRound) {
    return (
      <div className="gameplay">
        <div className="loading">
          <div className="loading-spinner"></div>
          <div>ກຳລັງໂຫຼດ...</div>
        </div>
      </div>
    );
  }

  if (isEliminated && !gameOver) {
    return (
      <div className="gameplay">
        <div className="game-background"></div>
        
        <div className="container">
          <div className="game-over fade-in">
            <div className="game-over-icon">😢</div>
            <div className="game-over-title">ທ່ານຖືກຕັດອອກ</div>
            <div className="game-over-message">
              ທ່ານຕອບຜິດໃນຮອບທີ່ {currentRound?.roundNumber || '?'}
              <br />
              ກຳລັງລໍຖ້າຜົນການແຂ່ງຂັນສຸດທ້າຍ...
            </div>
            <div style={{ marginTop: '20px', opacity: 0.7 }}>
              <div>ຜູ້ຫຼີ້ນທີ່ເຫຼືອ: {playersAlive} ຄົນ</div>
            </div>
            <button className="btn-home" onClick={handleGoHome} style={{ marginTop: '20px' }}>
              🏠 ກັບໜ້າແຮກ
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (gameOver) {
    const isWinner = gameOverData?.winnerId == playerId;
    
    return (
      <div className="gameplay">
        <div className="game-background"></div>
        
        <div className="container">
          <div className="game-over fade-in">
            <div className="game-over-icon">
              {isWinner ? '🏆' : '🎮'}
            </div>
            <div className="game-over-title">
              {isWinner ? '🏆 ທ່ານຊະນະ!' : 'ເກມຈົບແລ້ວ'}
            </div>
            <div className="game-over-message">
              {isWinner 
                ? `ຍິນດີດ້ວຍ! ທ່ານໄດ້ຮັບລາງວັນ ${gameOverData.prizeAmount} ບາດ`
                : gameOverData?.winnerId 
                  ? `ຜູ້ຫຼີ້ນ ${gameOverData.winnerId} ເປັນຜູ້ຊະນະ!`
                  : gameOverData?.message || 'ບໍ່ມີຜູ້ຊະນະໃນເກມນີ້'
              }
            </div>
            <button className="btn-home" onClick={handleGoHome}>
              🏠 ກັບໜ້າແຮກ
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="gameplay">
      <div className="game-background"></div>

      <div className="container">
        <div className="game-header slide-down">
          <div className="round-info">
            <div className="round-badge">
              ROUND {currentRound.roundNumber}
            </div>
            <div className="players-alive">
              <span>👥 ຜູ້ຫຼີ້ນທີ່ເຫຼືອ:</span>
              <span className="players-count">{playersAlive}</span>
            </div>
          </div>
          <div className="timer">
            <div className="timer-icon">⏱️</div>
            <div className={`timer-value ${timer <= 10 ? 'warning' : ''}`}>
              {timer}
            </div>
          </div>
        </div>

        <div className="question-card scale-in">
          <div className="question-label">ຄຳຖາມ</div>
          <div className="question-text">{currentRound.question}</div>
          {currentRound.questionImage && (
            <img 
              src={currentRound.questionImage} 
              alt="Question" 
              className="question-image"
            />
          )}
        </div>

        <div className="answers-grid fade-in">
          {currentRound?.answers && Array.isArray(currentRound.answers) && currentRound.answers.length > 0 ? (
            currentRound.answers.map((answer, index) => {
              if (!answer || typeof answer !== 'object') {
                return null;
              }

              const position = answer.position || index + 1;
              const text = answer.text || answer.answer_text || `ຄຳຕອບ ${position}`;
              const image = answer.image || answer.answer_image || null;
              const answerId = answer.answerId || answer.answer_id;

              return (
                <button
                  key={answerId || `answer-${index}`}
                  className={`answer-btn position-${position} ${
                    selectedAnswer === position ? 'selected' : ''
                  }`}
                  onClick={() => {
                    handleAnswerSelect({
                      position,
                      text,
                      answerId,
                      image,
                      answer_id: answer.answer_id,
                      answer_text: answer.answer_text,
                      answer_image: answer.answer_image
                    });
                  }}
                  disabled={selectedAnswer !== null || timer <= 0}
                >
                  <div className="answer-position">{position}</div>
                  <div className="answer-text">{text}</div>
                  {image && (
                    <img 
                      src={image} 
                      alt={`Answer ${position}`} 
                      className="answer-image"
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                  )}
                </button>
              );
            })
          ) : (
            <div className="error-message" style={{
              gridColumn: '1 / -1',
              textAlign: 'center',
              padding: '40px',
              background: 'rgba(255, 59, 92, 0.1)',
              borderRadius: '15px',
              border: '2px solid var(--accent-secondary)'
            }}>
              <div style={{ fontSize: '48px', marginBottom: '10px' }}>⚠️</div>
              <div style={{ fontSize: '18px', marginBottom: '10px' }}>
                ❌ ບໍ່ພົບຄຳຕອບ
              </div>
            </div>
          )}
        </div>
      </div>

      {showResults && resultsData && (
        <div className="results-overlay show">
          <div className="results-card">
            <div className="results-icon">
              {resultsData.isSafe ? '✅' : '❌'}
            </div>
            <div 
              className="results-title"
              style={{
                background: resultsData.isSafe 
                  ? 'linear-gradient(135deg, var(--accent-green), var(--accent-gold))'
                  : 'linear-gradient(135deg, var(--accent-secondary), var(--accent-gold))',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text'
              }}
            >
              {resultsData.isSafe ? 'ທ່ານລອດ!' : 'ທ່ານຕົກຮອບ!'}
            </div>
            <div className="results-message">
              {resultsData.isSafe
                ? selectedAnswer 
                  ? `ທ່ານເລືອກຂໍ້ ${selectedAnswer} ຊຶ່ງເປັນຄຳຕອບທີ່ຖືກຕ້ອງ!`
                  : `ທ່ານບໍ່ໄດ້ຕອບ ແຕ່ລອດເພາະກັງເຫຼືອຜູ້ຫຼີ້ນ`
                : selectedAnswer && resultsData.safePosition
                  ? `ທ່ານເລືອກຂໍ້ ${selectedAnswer} ແຕ່ຄຳຕອບທີ່ຖືກຄືຂໍ້ ${resultsData.safePosition}`
                  : `ທ່ານບໍ່ໄດ້ເລືອກຄຳຕອບ${resultsData.safePosition ? ` - ຄຳຕອບທີ່ຖືກຄືຂໍ້ ${resultsData.safePosition}` : ''}`
              }
            </div>
            {resultsData.isEliminated && (
              <div className="results-message" style={{ color: 'var(--accent-secondary)', marginTop: '10px', fontWeight: 'bold' }}>
                😢 ທ່ານຖືກຕັດອອກຈາກເກມແລ້ວ
              </div>
            )}
            <div className="results-stats">
              <div className="stat-box">
                <div className="stat-label">ຄຳຕອບທີ່ຖືກ</div>
                <div className="stat-value">
                  {resultsData.safePosition ? `ຂໍ້ ${resultsData.safePosition}` : 'N/A'}
                </div>
              </div>
              <div className="stat-box">
                <div className="stat-label">ຜູ້ຫຼີ້ນທີ່ເຫຼືອ</div>
                <div className="stat-value">{resultsData.remainingPlayers}</div>
              </div>
            </div>
            {!resultsData.isEliminated && (
              <div style={{ marginTop: '15px', fontSize: '14px', opacity: 0.8 }}>
                ⏳ ກຳລັງລໍຖ້າຮອບຕໍ່ໄປ...
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default Gameplay;