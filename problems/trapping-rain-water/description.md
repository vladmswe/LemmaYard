Picture a row of vertical columns standing side by side, each one unit wide. The array `height` lists their heights from left to right. After a heavy rain, water settles in the dips between columns; anything that would flow past the leftmost or rightmost column is lost.

Return the total number of unit squares of water that stay on top of the columns.

## Constraints

- `0 <= height.length <= 10^5`
- `0 <= height[i] <= 10^5`

## Notes

- An empty array, a single column, or any arrangement without a dip holds no water at all.
- The answer can be larger than `2^31`, but it always fits in a 64-bit integer.
- Quadratic-time solutions are too slow for the largest inputs.
