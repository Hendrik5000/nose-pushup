package app.alo.miraagent

import org.junit.Assert.*
import org.junit.Test

class ScreenHelpPolicyTest {
    @Test fun samplesLargeImagesAndRejectsInvalidMetadata() {
        assertEquals(1, ScreenHelpPolicy.previewSample(512, 1024))
        assertEquals(4, ScreenHelpPolicy.previewSample(1440, 3120))
        assertEquals(2, ScreenHelpPolicy.previewSample(1025, 800))
        assertNull(ScreenHelpPolicy.previewSample(0, 1024))
        assertNull(ScreenHelpPolicy.previewSample(16_385, 1024))
    }

    @Test fun speechBecomesOnlyABoundedNonblankDraft() {
        assertNull(ScreenHelpPolicy.speechDraft(null))
        assertNull(ScreenHelpPolicy.speechDraft(listOf("  ")))
        assertEquals("Was ist hier zu sehen?", ScreenHelpPolicy.speechDraft(
            listOf("", " Was ist hier zu sehen? "),
        ))
        assertEquals(ScreenHelpPolicy.maxPromptChars,
            ScreenHelpPolicy.speechDraft(listOf("x".repeat(2000)))?.length)
    }
}
