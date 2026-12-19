import java.util.*;

class Solution {
    public int firstOverdraft(int start, int[] changes) {
        long balance = start;
        for (int day = 1; day <= changes.length; day++) {
            balance += changes[day - 1];
            if (balance < 0) {
                return day;
            }
        }
        return 0;
    }
}
