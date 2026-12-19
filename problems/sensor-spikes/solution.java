import java.util.*;

class Solution {
    public int countSpikes(int[] readings, int margin) {
        int count = 0;
        for (int i = 1; i + 1 < readings.length; i++) {
            long here = readings[i];
            if (here - readings[i - 1] > margin && here - readings[i + 1] > margin) {
                count++;
            }
        }
        return count;
    }
}
