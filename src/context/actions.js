import { types, directions } from "./reducers";
import { generateFoodPosition, checkDirection } from "../utilities/snake";

const keys = {
  LEFT:       37,
  UP:         38,
  RIGHT:      39,
  DOWN:       40,
  arrowUp:    0,
  arrowRight: 1,
  arrowDown:  2,
  arrowLeft:  3,
};

export const useActions = (state, dispatch) => {

  function updateSnakePosition(event) {
    const { globalValues, players } = state;
    const { unit } = globalValues;

    const keyCode = event
      ? event.keyCode
        ? event.keyCode
        : event.predictType
      : null;

    // BUG FIX: velocity signs were all inverted in the previous version.
    // Canvas x increases →right, y increases →down.
    // So RIGHT = +x, LEFT = -x, DOWN = +y, UP = -y
    switch (keyCode) {
      case keys.RIGHT:
      case keys.arrowRight:
        dispatch({
          type: types.MOVE_SNAKE,
          payload: {
            isBackWrapping: checkDirection(directions.RIGHT, players[0].trails),
            playerId:  0,
            xVelocity: +unit,   // move right → x increases
            yVelocity: 0,
          },
        });
        return;

      case keys.LEFT:
      case keys.arrowLeft:
        dispatch({
          type: types.MOVE_SNAKE,
          payload: {
            isBackWrapping: checkDirection(directions.LEFT, players[0].trails),
            playerId:  0,
            xVelocity: -unit,   // move left → x decreases
            yVelocity: 0,
          },
        });
        return;

      case keys.DOWN:
      case keys.arrowDown:
        dispatch({
          type: types.MOVE_SNAKE,
          payload: {
            isBackWrapping: checkDirection(directions.DOWN, players[0].trails),
            playerId:  0,
            xVelocity: 0,
            yVelocity: +unit,   // move down → y increases
          },
        });
        return;

      case keys.UP:
      case keys.arrowUp:
        dispatch({
          type: types.MOVE_SNAKE,
          payload: {
            isBackWrapping: checkDirection(directions.UP, players[0].trails),
            playerId:  0,
            xVelocity: 0,
            yVelocity: -unit,   // move up → y decreases
          },
        });
        return;

      default:
        // No key pressed — keep moving in current direction
        dispatch({
          type: types.MOVE_SNAKE,
          payload: { playerId: 0, keepMoving: true },
        });
        return;
    }
  }

  function updateFoodPosition(foodId = null) {
    const { foods } = state;

    const newFood = generateFoodPosition(state);
    newFood.id    = foodId !== null ? foodId : foods.length;

    dispatch({ type: types.UPDATE_FOOD, payload: { newFood } });

    // Whenever a bomb spawns, also spawn a companion safe apple
    if (newFood.type === "bomb") {
      const stateWithBomb = {
        ...state,
        foods: [...(state.foods || []), newFood],
      };

      const companionApple  = generateFoodPosition(stateWithBomb);
      companionApple.type   = "apple";
      companionApple.color  = "#e53935";

      const maxId = foods.length > 0
        ? Math.max(...Object.keys(foods).map(Number))
        : 0;
      companionApple.id = Math.max(maxId + 1, (foodId !== null ? foodId : 0) + 1);

      dispatch({ type: types.UPDATE_FOOD, payload: { newFood: companionApple } });
    }
  }

  function updateTimer() {
    dispatch({ type: types.UPDATE_TIMER });
  }

  return {
    updateSnakePosition,
    updateFoodPosition,
    updateTimer,
  };
};