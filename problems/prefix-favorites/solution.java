import java.util.*;

class Solution {
    private static final class Node {
        final Node[] children = new Node[26];
        int count;
        String word = "";
    }

    public String[] favorites(String[] searches, String[] prefixes) {
        Map<String, Integer> counts = new HashMap<>();
        for (String q : searches) {
            counts.merge(q, 1, Integer::sum);
        }
        // Every trie node keeps the favourite among the words below it.
        Node root = new Node();
        for (Map.Entry<String, Integer> entry : counts.entrySet()) {
            String word = entry.getKey();
            int c = entry.getValue();
            Node node = root;
            for (int depth = 0; ; depth++) {
                if (c > node.count || (c == node.count && word.compareTo(node.word) < 0)) {
                    node.count = c;
                    node.word = word;
                }
                if (depth == word.length()) {
                    break;
                }
                int ch = word.charAt(depth) - 'a';
                if (node.children[ch] == null) {
                    node.children[ch] = new Node();
                }
                node = node.children[ch];
            }
        }
        String[] out = new String[prefixes.length];
        for (int i = 0; i < prefixes.length; i++) {
            Node node = root;
            for (int d = 0; d < prefixes[i].length() && node != null; d++) {
                node = node.children[prefixes[i].charAt(d) - 'a'];
            }
            out[i] = node == null ? "" : node.word;
        }
        return out;
    }
}
