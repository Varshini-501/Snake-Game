// src/components/SnakeCanvas/index.jsx
// Updated to support both keyboard AND webcam arrow control

import { useContext, useEffect, useCallback } from "react";
import { StoreContext } from "../../context/StoreContext";
import { types } from "../../context/reducers";
import { updateGameFrame } from "../../utilities/snake";
import WebcamController from "../WebcamController";
import "./SnakeCanvas.css";

function SnakeCanvas() {
  const { state, dispatch, actions } = useContext(StoreContext);

  // ── Webcam direction handler ─────────────────────────────────
  // Paper direction → OPPOSITE snake movement
  // Paper UP    → snake DOWN  (+y)
  // Paper DOWN  → snake UP    (-y)
  // Paper RIGHT → snake LEFT  (-x)
  // Paper LEFT  → snake RIGHT (+x)
  const handleWebcamDirection = useCallback((paperDirection) => {
    const unit = state.globalValues.unit;

    const directionMap = {
      UP:    { predictType: 2 }, // DOWN key code equivalent
      DOWN:  { predictType: 0 }, // UP key code equivalent
      RIGHT: { predictType: 3 }, // LEFT key code equivalent
      LEFT:  { predictType: 1 }, // RIGHT key code equivalent
    };

    const fakeEvent = directionMap[paperDirection];
    if (fakeEvent) {
      actions.updateSnakePosition(fakeEvent);
    }
  }, [state.globalValues.unit, actions]);

  // ── Keyboard + game loop ─────────────────────────────────────
  useEffect(() => {
    const snakeCanvas = document.getElementById("SnakeCanvas");
    const ctx         = snakeCanvas.getContext("2d");

    const keyHandler = (e) => actions.updateSnakePosition(e);
    document.addEventListener("keydown", keyHandler);

    requestAnimationFrame(
      updateGameFrame(state, snakeCanvas, {
        updateFood:          actions.updateFoodPosition,
        updateSnakePosition: actions.updateSnakePosition,
        updateGameStatus: () => dispatch({ type: types.UPDATE_GAME_STATUS }),
        updateUnit:       () => dispatch({ type: types.UPDATE_UNIT, payload: { ctx } }),
        updateSnakeLength: (playerId) =>
          dispatch({ type: types.UPDATE_LENGTH, payload: { playerId } }),
      })
    );

    return () => document.removeEventListener("keydown", keyHandler);
  }, [state]);

  return (
    <div className="snake-canvas-outer">

      {/* Webcam panel — left side */}
      <WebcamController
        onDirectionDetected={handleWebcamDirection}
        isGameStarted={state.globalValues.isGameStarted}
      />

      {/* Game canvas — center */}
      <div className="snake-canvas-wrapper">
        <canvas id="SnakeCanvas"></canvas>
      </div>

    </div>
  );
}

export default SnakeCanvas;