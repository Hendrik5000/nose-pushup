package app.alo.miraagent

/**
 * Owns connection state shared by asynchronous WebSocket callbacks and the service's
 * main-thread start/reconnect tasks. Android effects and actual scheduling stay in
 * MiraGatewayService; this class keeps their lifecycle decisions JVM-testable.
 */
internal class GatewayConnectionController<Socket : Any>(
    private val initialRetryDelayMs: Long = DEFAULT_INITIAL_RETRY_DELAY_MS,
    private val maxRetryDelayMs: Long = DEFAULT_MAX_RETRY_DELAY_MS,
) {
    companion object {
        private const val DEFAULT_INITIAL_RETRY_DELAY_MS = 1_000L
        private const val DEFAULT_MAX_RETRY_DELAY_MS = 60_000L
    }

    private val generations = ConnectionGeneration()
    private var socket: Socket? = null
    private var retryDelayMs = initialRetryDelayMs
    private var stopped = false
    private var reconnectPending = false

    init {
        require(initialRetryDelayMs > 0) { "Initial retry delay must be positive." }
        require(maxRetryDelayMs >= initialRetryDelayMs) {
            "Maximum retry delay must not be below the initial delay."
        }
    }

    private fun shouldIgnoreStartLocked(): Boolean = ConnectionStartPolicy.shouldIgnoreStart(
        stopped = stopped,
        hasSocket = socket != null,
        reconnectPending = reconnectPending,
    )

    @Synchronized
    fun shouldIgnoreStart(): Boolean = shouldIgnoreStartLocked()

    /** Accepts a service start and reserves its generation before identity loading begins. */
    @Synchronized
    fun prepareServiceStart(): Long? {
        if (shouldIgnoreStartLocked()) return null
        stopped = false
        reconnectPending = false
        return generations.begin()
    }

    /** Accepts only the still-pending retry for the still-current generation. */
    @Synchronized
    fun beginReconnect(generation: Long): Long? {
        if (stopped || !generations.isCurrent(generation) || !reconnectPending) return null
        reconnectPending = false
        return generations.begin()
    }

    @Synchronized
    fun canStartConnection(generation: Long): Boolean =
        !stopped && generations.isCurrent(generation)

    @Synchronized
    fun isCurrentGeneration(generation: Long): Boolean = generations.isCurrent(generation)

    @Synchronized
    fun isCurrentSocket(candidate: Socket): Boolean = socket === candidate

    @Synchronized
    fun canSendHeartbeat(generation: Long, candidate: Socket): Boolean =
        !stopped && generations.isCurrent(generation) && socket === candidate

    @Synchronized
    fun currentSocket(): Socket? = socket

    /**
     * Serializes socket submission with stop(): either stop wins before the factory,
     * or stop observes the attached socket. Recheck after the factory for reentrant stop.
     */
    @Synchronized
    fun createAndAttachSocket(
        generation: Long,
        cancelCreatedSocket: (Socket) -> Unit,
        createSocket: () -> Socket,
    ): Socket? {
        if (stopped || !generations.isCurrent(generation)) return null
        val newSocket = createSocket()
        if (stopped || !generations.isCurrent(generation)) {
            cancelCreatedSocket(newSocket)
            return null
        }
        socket = newSocket
        return newSocket
    }

    @Synchronized
    fun attachSocket(generation: Long, newSocket: Socket): Boolean {
        if (stopped || !generations.isCurrent(generation)) return false
        socket = newSocket
        return true
    }

    @Synchronized
    fun onSocketOpened(generation: Long): Boolean {
        if (!generations.isCurrent(generation)) return false
        reconnectPending = false
        retryDelayMs = initialRetryDelayMs
        return true
    }

    @Synchronized
    fun onSocketEnded(candidate: Socket, generation: Long): Boolean {
        if (!generations.isCurrent(generation)) return false
        if (socket === candidate) socket = null
        return true
    }

    @Synchronized
    fun nextReconnectDelayMs(generation: Long): Long? {
        if (stopped || !generations.isCurrent(generation) || reconnectPending) return null
        reconnectPending = true
        val delay = retryDelayMs
        retryDelayMs = (retryDelayMs * 2).coerceAtMost(maxRetryDelayMs)
        return delay
    }

    @Synchronized
    fun stop(): Socket? {
        stopped = true
        generations.invalidate()
        reconnectPending = false
        return socket.also { socket = null }
    }
}
