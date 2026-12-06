package app.alo.miraagent

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

class GatewayConnectionControllerTest {
    private class FakeSocket(val name: String) {
        var cancelled = false

        fun cancel() {
            cancelled = true
        }
    }

    private fun prepareServiceStart(controller: GatewayConnectionController<FakeSocket>): Long =
        controller.prepareServiceStart() ?: error("Service start should be accepted in this test.")

    private fun beginReconnect(
        controller: GatewayConnectionController<FakeSocket>,
        generation: Long,
    ): Long = controller.beginReconnect(generation)
        ?: error("Reconnect should be accepted in this test.")

    @Test
    fun activeSocketAndPendingRetryAreVisibleToStartPolicy() {
        val controller = GatewayConnectionController<FakeSocket>()
        assertFalse(controller.shouldIgnoreStart())

        val generation = prepareServiceStart(controller)
        val socket = FakeSocket("first")
        assertTrue(controller.attachSocket(generation, socket))

        assertTrue(controller.shouldIgnoreStart())
        assertTrue(controller.onSocketOpened(generation))
        assertTrue(controller.canSendHeartbeat(generation, socket))
        assertTrue(controller.onSocketEnded(socket, generation))
        assertFalse(controller.isCurrentSocket(socket))

        assertEquals(1_000L, controller.nextReconnectDelayMs(generation))
        assertNull(controller.nextReconnectDelayMs(generation))
        assertTrue(controller.shouldIgnoreStart())
        assertNull(controller.prepareServiceStart())
        assertNull(controller.stop())
        assertNull(controller.beginReconnect(generation))
        assertFalse(controller.canStartConnection(generation))

        val restartedGeneration = prepareServiceStart(controller)
        assertFalse(controller.shouldIgnoreStart())
        assertTrue(controller.attachSocket(restartedGeneration, FakeSocket("restarted")))
        assertTrue(controller.shouldIgnoreStart())
    }

    @Test
    fun retriesBackOffToCapAndSuccessfulOpenResetsDelay() {
        val controller = GatewayConnectionController<FakeSocket>(
            initialRetryDelayMs = 50L,
            maxRetryDelayMs = 120L,
        )
        var generation = prepareServiceStart(controller)

        listOf(50L, 100L, 120L, 120L).forEachIndexed { index, expectedDelay ->
            val socket = FakeSocket("attempt-$index")
            assertTrue(controller.attachSocket(generation, socket))
            assertTrue(controller.onSocketEnded(socket, generation))
            assertEquals(expectedDelay, controller.nextReconnectDelayMs(generation))
            generation = beginReconnect(controller, generation)
        }

        val recoveredSocket = FakeSocket("recovered")
        assertTrue(controller.attachSocket(generation, recoveredSocket))
        assertTrue(controller.onSocketOpened(generation))
        assertTrue(controller.onSocketEnded(recoveredSocket, generation))
        assertEquals(50L, controller.nextReconnectDelayMs(generation))
    }

    @Test
    fun stopDuringIdentityLoadingInvalidatesTheReservedServiceStart() {
        val controller = GatewayConnectionController<FakeSocket>()
        val generation = prepareServiceStart(controller)
        assertTrue(controller.canStartConnection(generation))

        assertNull(controller.stop())
        assertFalse(controller.canStartConnection(generation))
        assertFalse(controller.attachSocket(generation, FakeSocket("late-after-start-stop")))
    }

    @Test
    fun stopAfterRetryIsAcceptedPreventsTheSocketFromStarting() {
        val controller = GatewayConnectionController<FakeSocket>()
        val generation = prepareServiceStart(controller)
        val socket = FakeSocket("ended")
        assertTrue(controller.attachSocket(generation, socket))
        assertTrue(controller.onSocketEnded(socket, generation))
        assertEquals(1_000L, controller.nextReconnectDelayMs(generation))

        val retryGeneration = beginReconnect(controller, generation)
        assertTrue(controller.canStartConnection(retryGeneration))
        assertNull(controller.stop())
        assertFalse(controller.canStartConnection(retryGeneration))
        assertFalse(controller.attachSocket(retryGeneration, FakeSocket("late-after-retry-stop")))
    }

    @Test
    fun reentrantStopDuringSocketFactoryCancelsTheUnattachedSocket() {
        val controller = GatewayConnectionController<FakeSocket>()
        val generation = prepareServiceStart(controller)
        val createdSocket = FakeSocket("created-before-reentrant-stop")

        val result = controller.createAndAttachSocket(
            generation = generation,
            cancelCreatedSocket = { it.cancel() },
            createSocket = {
                controller.stop()
                createdSocket
            },
        )

        assertNull(result)
        assertTrue(createdSocket.cancelled)
        assertNull(controller.currentSocket())
        assertFalse(controller.canStartConnection(generation))
    }

    @Test
    fun stopWaitsForSocketSubmissionAndThenTakesTheAttachedSocket() {
        val controller = GatewayConnectionController<FakeSocket>()
        val generation = prepareServiceStart(controller)
        val factoryEntered = CountDownLatch(1)
        val releaseFactory = CountDownLatch(1)
        val stopAttempted = CountDownLatch(1)
        val stopFinished = CountDownLatch(1)
        val createdSocket = FakeSocket("created")
        val factoryResult = AtomicReference<FakeSocket?>()
        val stoppedSocket = AtomicReference<FakeSocket?>()
        val creator = Thread {
            factoryResult.set(
                controller.createAndAttachSocket(
                    generation = generation,
                    cancelCreatedSocket = { it.cancel() },
                    createSocket = {
                        factoryEntered.countDown()
                        check(releaseFactory.await(5, TimeUnit.SECONDS))
                        createdSocket
                    },
                ),
            )
        }
        val stopper = Thread {
            stopAttempted.countDown()
            stoppedSocket.set(controller.stop())
            stopFinished.countDown()
        }

        try {
            creator.start()
            assertTrue(factoryEntered.await(5, TimeUnit.SECONDS))
            stopper.start()
            assertTrue(stopAttempted.await(5, TimeUnit.SECONDS))

            val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5)
            while (stopper.state != Thread.State.BLOCKED && System.nanoTime() < deadline) {
                Thread.yield()
            }
            assertEquals(Thread.State.BLOCKED, stopper.state)
        } finally {
            releaseFactory.countDown()
            creator.join(TimeUnit.SECONDS.toMillis(5))
            stopper.join(TimeUnit.SECONDS.toMillis(5))
        }

        assertFalse(creator.isAlive)
        assertFalse(stopper.isAlive)
        assertTrue(stopFinished.count == 0L)
        assertSame(createdSocket, factoryResult.get())
        assertSame(createdSocket, stoppedSocket.get())
        assertNull(controller.currentSocket())
        assertFalse(controller.canStartConnection(generation))
    }

    @Test
    fun stopInvalidatesCallbacksAndReturnsActiveSocket() {
        val controller = GatewayConnectionController<FakeSocket>()
        val generation = prepareServiceStart(controller)
        val socket = FakeSocket("active")
        assertTrue(controller.attachSocket(generation, socket))

        assertSame(socket, controller.stop())
        assertNull(controller.currentSocket())
        assertFalse(controller.isCurrentGeneration(generation))
        assertFalse(controller.attachSocket(generation, FakeSocket("late-after-stop")))
        assertFalse(controller.canSendHeartbeat(generation, socket))
        assertFalse(controller.onSocketOpened(generation))
        assertNull(controller.beginReconnect(generation))
        assertNull(controller.nextReconnectDelayMs(generation))
        assertFalse(controller.shouldIgnoreStart())
        assertFalse(controller.canStartConnection(generation))

        val restartedGeneration = prepareServiceStart(controller)
        assertTrue(controller.isCurrentGeneration(restartedGeneration))
        assertTrue(controller.canStartConnection(restartedGeneration))
        assertFalse(controller.shouldIgnoreStart())
    }

    @Test
    fun staleSocketEventsCannotClearOrReconnectOverNewerConnection() {
        val controller = GatewayConnectionController<FakeSocket>()
        val oldGeneration = prepareServiceStart(controller)
        val oldSocket = FakeSocket("old")
        assertTrue(controller.attachSocket(oldGeneration, oldSocket))
        assertTrue(controller.onSocketEnded(oldSocket, oldGeneration))
        assertEquals(1_000L, controller.nextReconnectDelayMs(oldGeneration))

        val currentGeneration = beginReconnect(controller, oldGeneration)
        val currentSocket = FakeSocket("current")
        assertTrue(controller.attachSocket(currentGeneration, currentSocket))

        assertFalse(controller.attachSocket(oldGeneration, FakeSocket("late-old")))
        assertFalse(controller.onSocketEnded(oldSocket, oldGeneration))
        assertFalse(controller.onSocketOpened(oldGeneration))
        assertNull(controller.nextReconnectDelayMs(oldGeneration))
        assertTrue(controller.isCurrentGeneration(currentGeneration))
        assertTrue(controller.isCurrentSocket(currentSocket))
    }
}
