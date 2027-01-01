package bad.robot.temperature

import java.io.File

import bad.robot.logging.Log
import bad.robot.temperature.rrd._
import bad.robot.temperature.server.{AllTemperatures, Connections, TemperatureEndpoint}
import bad.robot.temperature.task.{FixedTimeMeasurement, RecordTemperatures}
import cats.effect.IO
import cats.effect.unsafe.implicits.global
import org.http4s.Method.PUT
import org.http4s.Status.NoContent
import org.http4s.implicits._
import org.http4s.{EntityEncoder, Request}
import org.rrd4j.ConsolFun.AVERAGE
import org.rrd4j.core.RrdDb
import org.specs2.mutable.Specification

import scala.concurrent.duration.Duration

/** The main job: what machines send ends up in the database, under the right sensor */
class RecordingTest extends Specification {

  private implicit val encoder: EntityEncoder[IO, Measurement] = jsonEncoder[Measurement]

  private val hosts = List(Host("bedroom"), Host("lounge"))
  private val frequency = 30
  // old enough not to count as a current temperature, which other tests look at
  private val start = (Seconds.now().value / frequency) * frequency - 1200
  private val times = (1 to 5).map(start + _ * frequency).toList

  "Temperatures sent by machines are recorded against the sensor they came from" >> {
    val file = emptyDatabase
    val temperatures = AllTemperatures()
    val endpoint = TemperatureEndpoint(temperatures, Connections()).orNotFound
    def send(measurement: Measurement) =
      endpoint.run(Request[IO](PUT, uri"/temperature").withEntity(measurement)).unsafeRunSync().status

    val responses = times.flatMap(time => List(
      send(measurement("lounge", time, 20.5, Double.NaN, 22.5)),
      send(measurement("bedroom", time, 10.5))
    ))
    responses.distinct must_== List(NoContent)

    record(temperatures, file)

    recorded(file, "bedroom-sensor-1") must_== times.map(_ => 10.5)
    recorded(file, "bedroom-sensor-2") must beEmpty
    recorded(file, "lounge-sensor-1") must_== times.map(_ => 20.5)
    recorded(file, "lounge-sensor-2") must beEmpty
    recorded(file, "lounge-sensor-3") must_== times.map(_ => 22.5)
  }

  "Temperatures are recorded oldest first, whatever order they arrived in" >> {
    val file = emptyDatabase
    val temperatures = AllTemperatures()
    List(3, 0, 4, 1, 2).foreach(i => temperatures.put(measurement("lounge", times(i), 20.0 + i)))

    record(temperatures, file)

    recorded(file, "lounge-sensor-1") must_== List(20.0, 21.0, 22.0, 23.0, 24.0)
  }

  private def measurement(host: String, time: Long, celsius: Double*) =
    Measurement(Host(host), Seconds(time), celsius.toList.zipWithIndex.map { case (value, i) => SensorReading(s"28-$i", Temperature(value)) })

  private def record(temperatures: AllTemperatures, file: File): Unit =
    RecordTemperatures(temperatures, (measurement: FixedTimeMeasurement) => RrdUpdate(hosts, file).apply(measurement), Log).run()

  private def emptyDatabase: File = {
    val file = File.createTempFile("test", ".rrd")
    RrdFile(hosts, Duration(frequency, "seconds"), file).create(Seconds(start))
    file
  }

  private def recorded(file: File, sensor: String): List[Double] = {
    val database = RrdDb.of(file.getAbsolutePath)
    try database.createFetchRequest(AVERAGE, times.head, times.last).fetchData().getValues(sensor).toList.filterNot(_.isNaN)
    finally database.close()
  }
}
