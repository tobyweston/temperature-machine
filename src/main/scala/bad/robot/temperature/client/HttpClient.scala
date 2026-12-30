package bad.robot.temperature.client

import cats.effect.{IO, Resource}
import org.http4s.client.Client
import org.http4s.ember.client.EmberClientBuilder

import scala.concurrent.duration._

object HttpClient {

  private val DefaultTimeout = 5.minutes

  def apply(): Resource[IO, Client[IO]] = EmberClientBuilder.default[IO]
    .withTimeout(DefaultTimeout)
    .withIdleConnectionTime(DefaultTimeout)
    .build

}
