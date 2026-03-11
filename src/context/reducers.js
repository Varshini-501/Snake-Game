import { generateSnakePosition } from "../utilities/snake";

const UNIT = 28;

// Snake starts in the center, stationary, 4 blocks side by side
const START_COL = 8;
const START_ROW = 8;

const INITIAL_TRAILS = [
  [UNIT * START_COL,       UNIT * START_ROW],
  [UNIT * (START_COL - 1), UNIT * START_ROW],
  [UNIT * (START_COL - 2), UNIT * START_ROW],
  [UNIT * (START_COL - 3), UNIT * START_ROW],
];

export const initialState = {
  globalValues: {
    ctx: "",
    unit: UNIT,
    snakeCanvas: {
      isResized: false,
      widthPortion: 0.72,
      heightPortion: 0.80,
    },
    isGameOver: false,
    isGameStarted: false,
    timeLeft: 100,
    score: 0,
  },

  players: [
    {
      name: "player 1",
      color: "#3d8fdb",
      xVelocity: 0,    // FIX: start stationary — player chooses direction
      yVelocity: 0,
      length: 4,
      trails: INITIAL_TRAILS,
    },
  ],

  // Evenly spread across all 4 quadrants of the board
  obstacles: [
    // Top-left
    { x: UNIT * 3,  y: UNIT * 3  },
    { x: UNIT * 5,  y: UNIT * 6  },
    // Top-right
    { x: UNIT * 14, y: UNIT * 3  },
    { x: UNIT * 12, y: UNIT * 6  },
    // Middle
    { x: UNIT * 7,  y: UNIT * 10 },
    { x: UNIT * 10, y: UNIT * 10 },
    // Bottom-left
    { x: UNIT * 3,  y: UNIT * 15 },
    { x: UNIT * 6,  y: UNIT * 18 },
    // Bottom-right
    { x: UNIT * 13, y: UNIT * 15 },
    { x: UNIT * 11, y: UNIT * 18 },
  ],

  foods: [],
};

export const types = {
  MOVE_SNAKE:         "MOVE_SNAKE",
  UPDATE_LENGTH:      "UPDATE_LENGTH",
  UPDATE_UNIT:        "UPDATE_UNIT",
  UPDATE_FOOD:        "UPDATE_FOOD",
  UPDATE_GAME_START:  "UPDATE_GAME_START",
  UPDATE_GAME_STATUS: "UPDATE_GAME_STATUS",
  UPDATE_TIMER:       "UPDATE_TIMER",
};

export const directions = {
  LEFT:  "left",
  UP:    "up",
  RIGHT: "right",
  DOWN:  "down",
};

export const reducer = (state = initialState, action) => {
  switch (action.type) {

    case types.MOVE_SNAKE: {
      const { playerId, xVelocity, yVelocity, keepMoving, isBackWrapping } = action.payload;
      const player = state.players[playerId];

      if (!keepMoving && !isBackWrapping) {
        player.xVelocity = xVelocity;
        player.yVelocity = yVelocity;
      }

      // Don't move at all if velocity is still 0,0 (game just started)
      if (player.xVelocity === 0 && player.yVelocity === 0) {
        return { ...state };
      }

      const newTrails = generateSnakePosition({
        currentLength: player.length,
        currentTrails: player.trails,
        currentXYVelocity: {
          xVelocity: player.xVelocity,
          yVelocity: player.yVelocity,
        },
      });

      state.players[playerId] = { ...player, trails: newTrails };
      return { ...state };
    }

    case types.UPDATE_UNIT: {
      state.globalValues.ctx = action.payload.ctx;
      return { ...state };
    }

    case types.UPDATE_LENGTH: {
      const { playerId } = action.payload;
      state.players[playerId] = {
        ...state.players[playerId],
        length: state.players[playerId].length + 1,
      };
      return { ...state };
    }

    case types.UPDATE_FOOD: {
      const { newFood } = action.payload;
      state.foods[newFood.id] = newFood;
      return { ...state };
    }

    case types.UPDATE_GAME_START: {
      state.globalValues.isGameStarted = !state.globalValues.isGameStarted;
      return { ...state };
    }

    case types.UPDATE_GAME_STATUS: {
      state.globalValues.isGameOver = !state.globalValues.isGameOver;
      return { ...state };
    }

    case types.UPDATE_TIMER: {
      state.globalValues.timeLeft   -= 1;
      state.globalValues.score       = Math.max(0, state.globalValues.score);
      if (state.globalValues.timeLeft <= 0) {
        state.globalValues.isGameOver = true;
      }
      return { ...state };
    }

    default:
      return state;
  }
};