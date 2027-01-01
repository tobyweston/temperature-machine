package bad.robot.temperature

import java.time.{Clock, Duration, Instant, ZoneId, ZoneOffset}

/** A clock that only moves when it's told to */
class MovableClock(private var now: Instant) extends Clock {
  def advance(duration: Duration): Unit = now = now.plus(duration)
  def instant(): Instant = now
  def getZone: ZoneId = ZoneOffset.UTC
  def withZone(zone: ZoneId): Clock = this
}
