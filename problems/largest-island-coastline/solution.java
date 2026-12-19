import java.util.*;

class Solution {
    public int coastline(String[] grid) {
        int rows = grid.length;
        int cols = grid[0].length();
        boolean[] seen = new boolean[rows * cols];
        int[] queue = new int[rows * cols];
        int[][] steps = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
        int bestArea = 0;
        int bestCoast = 0;
        for (int sr = 0; sr < rows; sr++) {
            for (int sc = 0; sc < cols; sc++) {
                if (grid[sr].charAt(sc) != '#' || seen[sr * cols + sc]) {
                    continue;
                }
                seen[sr * cols + sc] = true;
                int head = 0;
                int tail = 0;
                queue[tail++] = sr * cols + sc;
                int area = 0;
                int coast = 0;
                while (head < tail) {
                    int cell = queue[head++];
                    int r = cell / cols;
                    int c = cell % cols;
                    area++;
                    for (int[] step : steps) {
                        int nr = r + step[0];
                        int nc = c + step[1];
                        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr].charAt(nc) == '#') {
                            if (!seen[nr * cols + nc]) {
                                seen[nr * cols + nc] = true;
                                queue[tail++] = nr * cols + nc;
                            }
                        } else {
                            coast++;
                        }
                    }
                }
                if (area > bestArea || (area == bestArea && coast > bestCoast)) {
                    bestArea = area;
                    bestCoast = coast;
                }
            }
        }
        return bestCoast;
    }
}
