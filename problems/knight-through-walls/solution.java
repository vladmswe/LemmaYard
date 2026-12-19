import java.util.*;

class Solution {
    private static final int[][] JUMPS = {{1, 2}, {1, -2}, {-1, 2}, {-1, -2}, {2, 1}, {2, -1}, {-2, 1}, {-2, -1}};

    public int knightMoves(String[] board) {
        int rows = board.length;
        int cols = board[0].length();
        int start = -1;
        int target = -1;
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                char ch = board[r].charAt(c);
                if (ch == 'S') {
                    start = r * cols + c;
                } else if (ch == 'T') {
                    target = r * cols + c;
                }
            }
        }
        int[] dist = new int[rows * cols];
        Arrays.fill(dist, -1);
        dist[start] = 0;
        int[] queue = new int[rows * cols];
        int head = 0;
        int tail = 0;
        queue[tail++] = start;
        while (head < tail) {
            int cell = queue[head++];
            if (cell == target) {
                return dist[cell];
            }
            int r = cell / cols;
            int c = cell % cols;
            for (int[] jump : JUMPS) {
                int nr = r + jump[0];
                int nc = c + jump[1];
                if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && board[nr].charAt(nc) != '#' && dist[nr * cols + nc] < 0) {
                    dist[nr * cols + nc] = dist[cell] + 1;
                    queue[tail++] = nr * cols + nc;
                }
            }
        }
        return -1;
    }
}
