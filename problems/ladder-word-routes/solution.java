import java.util.*;

class Solution {
    private static final int MOD = 1_000_000_007;

    public int countShortestLadders(String start, String goal, String[] words) {
        if (start.equals(goal)) {
            return 1;
        }
        Set<String> dictionary = new HashSet<>(Arrays.asList(words));
        if (!dictionary.contains(goal)) {
            return 0;
        }
        Set<String> seen = new HashSet<>();
        seen.add(start);
        Map<String, Integer> ways = new HashMap<>();
        ways.put(start, 1);
        while (!ways.isEmpty()) {
            Map<String, Integer> next = new HashMap<>();
            for (Map.Entry<String, Integer> entry : ways.entrySet()) {
                char[] word = entry.getKey().toCharArray();
                int count = entry.getValue();
                for (int i = 0; i < word.length; i++) {
                    char original = word[i];
                    for (char ch = 'a'; ch <= 'z'; ch++) {
                        if (ch == original) {
                            continue;
                        }
                        word[i] = ch;
                        String cand = new String(word);
                        if (dictionary.contains(cand) && !seen.contains(cand)) {
                            next.merge(cand, count, (a, b) -> (a + b) % MOD);
                        }
                    }
                    word[i] = original;
                }
            }
            if (next.containsKey(goal)) {
                return next.get(goal);
            }
            seen.addAll(next.keySet());
            ways = next;
        }
        return 0;
    }
}
