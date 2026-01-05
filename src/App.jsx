import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import RoomSelection from './pages/Roomselection';
import WaitingRoom from './pages/Waitingroom';
import Gameplay from './pages/Gameplay';
import './App.css';


function App() {

  
  return (
    <Router>
      <Routes>
        <Route path="/" element={<RoomSelection />} />
        <Route path="/waiting" element={<WaitingRoom />} />
        <Route path="/gameplay" element={<Gameplay />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default App;