package ru.igrolet.app.data

object ContentSafety {
    private val forbiddenPatterns = listOf(
        Regex("https?://", RegexOption.IGNORE_CASE),
        Regex("www\\.", RegexOption.IGNORE_CASE),
        Regex("t\\.me/", RegexOption.IGNORE_CASE),
        Regex("@[a-z0-9_]{2,}", RegexOption.IGNORE_CASE),
        Regex("\\+?\\d[\\d\\s\\-()]{7,}\\d"),
        Regex("[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}", RegexOption.IGNORE_CASE),
        Regex("(казино|ставк|наркот|убий|порно|дурак|идиот)", RegexOption.IGNORE_CASE),
    )

    fun check(text: String): String? {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) {
            return "Напиши немного текста перед публикацией."
        }
        for (pattern in forbiddenPatterns) {
            if (pattern.containsMatchIn(trimmed)) {
                return "Публикация отклонена: нельзя указывать ссылки, контакты, телефоны и неподходящие слова."
            }
        }
        return null
    }
}
