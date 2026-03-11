import { useContext, useEffect } from "react";
import { StoreContext } from "../../context/StoreContext";

import SnakeCanvas from "../SnakeCanvas";

import "./GameBoard.scss";

function GameBoard() {
  const { state, actions } = useContext(StoreContext);

  function restartGame() {
    window.location.reload();
  }

  useEffect(() => {
    const timer = setInterval(() => {
      actions.updateTimer();
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const timeLeft = state.globalValues.timeLeft;
  const isLowTime = timeLeft <= 10;

  return (
    <div id="GameBoard">

      {/* Floating decorative clouds */}
      <div className="cloud cloud-1">☁️</div>
      <div className="cloud cloud-2">☁️</div>
      <div className="cloud cloud-3">⛅</div>

      {/* Top info bar */}
      <div className="info-bar">

        <div className="game-title-wrap">
          <span className="title-snake-emoji">🐍</span>
          <h1 className="game-title">Snake Arena</h1>
          <span className="title-snake-emoji flip">🐍</span>
        </div>

        <div className="game-stats">

          <div className={`stat-chip timer-chip ${isLowTime ? "low-time" : ""}`}>
            <span className="stat-icon">⏱️</span>
            <span className="stat-label">Time</span>
            <span className="stat-value">{timeLeft}s</span>
          </div>

          <div className="stat-chip score-chip">
            <span className="stat-icon">⭐</span>
            <span className="stat-label">Score</span>
            <span className="stat-value">{state.globalValues.score}</span>
          </div>

        </div>

      </div>

      {/* Legend bar */}
      <div className="legend-bar">
        <span className="legend-item">🍎 +10</span>
        <span className="legend-item golden">🌟 +30</span>
        <span className="legend-item danger">💣 -10</span>
        <span className="legend-item">🪨 Avoid!</span>
      </div>

      {/* Main canvas */}
      <div className="main-canvas">
        <SnakeCanvas />
      </div>

      {/* Bottom bar */}
      <div className="btm-bar">
        <span className="btm-hint">🕹️ Use arrow keys to move the snake!</span>
      </div>

      {/* Game Over overlay */}
      {state.globalValues.isGameOver && (
        <div className="game-over">
          <div className="game-over-card">

            <div className="game-over-emoji">
              {state.globalValues.score >= 100 ? "🏆" : state.globalValues.score >= 50 ? "🥳" : "😅"}
            </div>

            <h1 className="game-over-title">
              {state.globalValues.score >= 100 ? "Amazing!" : state.globalValues.score >= 50 ? "Great Job!" : "Time's Up!"}
            </h1>

            <div className="final-score-wrap">
              <span className="final-score-label">Your Score</span>
              <span className="final-score-value">{state.globalValues.score}</span>
            </div>

            <div className="score-stars">
              {state.globalValues.score >= 30  ? "⭐" : "☆"}
              {state.globalValues.score >= 60  ? "⭐" : "☆"}
              {state.globalValues.score >= 100 ? "⭐" : "☆"}
            </div>

            <button className="play-again-btn" onClick={restartGame}>
              🎮 Play Again!
            </button>

          </div>
        </div>
      )}

    </div>
  );
}

export default GameBoard;