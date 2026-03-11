import { useContext } from "react";
import { StoreContext } from "../../context/StoreContext";
import { types } from "../../context/reducers";

import InfoBoard from "../InfoBoard";

import "./EntryBoard.scss";

function EntryBoard() {
  const { dispatch } = useContext(StoreContext);

  function startGame() {
    console.log("START CLICKED");
    dispatch({ type: types.UPDATE_GAME_START });
  }

  return (
    <div id="EntryBoard">

      {/* Floating background decorations */}
      <div className="bg-deco deco-1">🍎</div>
      <div className="bg-deco deco-2">⭐</div>
      <div className="bg-deco deco-3">💣</div>
      <div className="bg-deco deco-4">🌿</div>
      <div className="bg-deco deco-5">🍏</div>
      <div className="bg-deco deco-6">🌟</div>

      {/* Left side */}
      <div className="left-side">

        <div className="left-side__top">

          {/* Snake mascot */}
          <div className="snake-mascot">
            <span className="mascot-snake">🐍</span>
            <div className="mascot-speech">Hey! Catch me if you can!</div>
          </div>

          <h1 className="title">
            <span className="title-word t1">Snake</span>
            <span className="title-word t2">Arena</span>
          </h1>

          <p className="subtitle">
            🎮 Control the snake with your keyboard!<br/>
            🍎 Eat apples • 🌟 Golden = bonus • 💣 Avoid bombs!
          </p>

          <ul className="infos">
            <li className="info">
              {/* Created by{" "} */}
              <a href="https://www.vinceshao.com/" target="_blank" rel="noreferrer">
               {/* Vince MingPu Shao */}
              </a>
            </li>
            <li className="info">
              {/* Powered by{" "} */}
              <a href="https://teachablemachine.withgoogle.com/" target="_blank" rel="noreferrer">
                {/* Google's Teachable Machine */}
              </a>
            </li>
            <li className="info">
              {/* Source code on{" "} */}
              <a href="https://github.com/vince19972/TeachableSnake" target="_blank" rel="noreferrer">
                {/* GitHub */}
              </a>
            </li>
          </ul>

        </div>

        <div className="left-side__btm">
          <button className="start-btn" onClick={startGame}>
            <span className="btn-icon">🎮</span>
            <span className="btn-text">START!</span>
          </button>
          <p className="start-hint">Press to begin your adventure</p>
        </div>

      </div>

      {/* Right side */}
      <div className="right-side">
        <InfoBoard />
      </div>

    </div>
  );
}

export default EntryBoard;