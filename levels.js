/**
 * Level Configuration
 * 
 * This file contains the settings for each level.
 * You can adjust the length, gaps, platforms, enemies, and powerups here.
 */

const LEVEL_CONFIG = {
    1: {
        // Total length of the level in tiles (1 tile = 32 pixels)
        length: 400,

        // Gaps in the floor
        // start: start tile index
        // end: end tile index (exclusive)
        // Ensure gaps are jumpable (max 3-4 tiles)
        gaps: [
            { start: 80, end: 82 },
            { start: 150, end: 153 },
            { start: 260, end: 263 },
            { start: 320, end: 322 }
        ],

        // Platforms
        // x: start tile x-coordinate
        // y: height in tiles from the bottom (e.g., 10 is 10 tiles up)
        // length: width in tiles
        platforms: [
            { x: 15, y: 5, length: 5 },  // Easy first platform
            { x: 25, y: 8, length: 3 },
            { x: 35, y: 6, length: 4 },
            { x: 50, y: 10, length: 5 },
            { x: 70, y: 8, length: 3 },
            { x: 90, y: 12, length: 4 },
            { x: 110, y: 10, length: 5 },
            { x: 130, y: 8, length: 3 },
            { x: 160, y: 12, length: 4 },
            { x: 200, y: 10, length: 5 },
            { x: 230, y: 6, length: 3 },
            { x: 280, y: 8, length: 4 },
            { x: 350, y: 5, length: 5 }
        ],

        // Enemies
        // x: x-coordinate in pixels
        // y: y-coordinate in pixels (usually 400 for ground)
        enemies: [
            { x: 800, y: 400 },  // Moved further back (was 600)
            { x: 1200, y: 400 },
            { x: 1600, y: 400 },
            { x: 2200, y: 400 },
            { x: 2800, y: 400 },
            { x: 3400, y: 400 }
        ],

        // Powerups
        // x: x-coordinate in pixels
        // y: y-coordinate in pixels
        powerups: [
            { x: 500, y: 300 },
            { x: 2200, y: 300 }
        ],

        // Flagpole position (tile x-coordinate)
        flagpole: 390
    }
};
