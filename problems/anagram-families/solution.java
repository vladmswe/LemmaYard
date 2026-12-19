import java.util.*;

class Solution {
    public int[] anagramFamilies(String[] words) {
        Map<String, Integer> sizes = new HashMap<>();
        for (String word : words) {
            char[] letters = word.toCharArray();
            Arrays.sort(letters);
            sizes.merge(new String(letters), 1, Integer::sum);
        }
        int shared = 0;
        int largest = 0;
        for (int size : sizes.values()) {
            if (size >= 2) {
                shared++;
            }
            largest = Math.max(largest, size);
        }
        return new int[] {shared, largest};
    }
}
