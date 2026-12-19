package app.alo.miraagent

internal object ScreenHelpPolicy {
    const val maxImageBytes = 8 * 1024 * 1024
    const val maxPreviewSide = 1024
    const val maxPromptChars = 1_000

    fun previewSample(width: Int, height: Int): Int? {
        if (width <= 0 || height <= 0 || width > 16_384 || height > 16_384) return null
        var sample = 1
        val longest = maxOf(width, height)
        while ((longest.toLong() + sample - 1) / sample > maxPreviewSide) sample *= 2
        return sample
    }

    fun speechDraft(result: List<String>?): String? =
        result.orEmpty().firstOrNull { it.isNotBlank() }?.trim()?.take(maxPromptChars)
}
