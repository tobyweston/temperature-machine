package bad.robot.temperature.server

import cats.effect.unsafe.implicits.global
import java.io._

import bad.robot.temperature.Files
import bad.robot.temperature.ds18b20.SensorHealth
import bad.robot.temperature.rrd.Host
import cats.effect.IO
import org.http4s.Method.GET
import org.http4s.ember.client.EmberClientBuilder
import org.http4s.{Request, Status, Uri}
import org.specs2.mutable.Specification
import org.specs2.specification.AfterAll

import scala.concurrent.duration._

class HttpServerTest extends Specification with AfterAll {

  // port 0 picks any free port, so a busy port on the build machine can't break (or fool) the test
  val (server, stopServer) = new HttpServer(0, List(Host("example"))).build(AllTemperatures(), Connections(), SensorHealth()).allocated.unsafeRunSync()
  val (client, stopClient) = EmberClientBuilder.default[IO].build.allocated.unsafeRunSync()

  "index.html can be loaded" >> {
    assertOk(Request(GET, path("")))
  }

  "temperature.json can be loaded" >> {
    maybeCreateJsonFile()
    assertOk(Request(GET, path("/temperature.json")))
  }

  "temperature.csv can be loaded" >> {
    maybeCreateJsonFile()
    assertOk(Request(GET, path("/temperatures.csv")))
  }

  "RRD chart / image can be loaded" >> {
    maybeCreateFile("temperature-1-days.png")
    assertOk(Request(GET, path("/temperature-1-days.png")))
  }

  // the static files here are stand-ins from src/test/resources, as the real UI is only added when packaging
  "Some java script can be loaded" >> {
    assertOk(Request(GET, path("/static/js/main.js")))
  }

  "Some css can be loaded" >> {
    assertOk(Request(GET, path("/static/css/main.css")))
  }

  "image can be loaded" >> {
    assertOk(Request(GET, path("/images/icon.svg")))
  }

  "list of connections can be retrieved" >> {
    assertOk(Request(GET, path("/connections")))
  }

  "list of recent connections can be retrieved" >> {
    assertOk(Request(GET, path("/connections/active/within/5/mins")))
  }

  "get the local machine's log over http" >> {
    maybeCreateFile("temperature-machine.log")
    assertOk(Request(GET, path("/log")))
  }

  "get version info" >> {
    assertOk(Request(GET, path("/version")))
  }

  "get info about the machine" >> {
    assertOk(Request(GET, path("/machine")))
  }

  def assertOk(request: Request[IO]) = {
    val (status, body) = client.run(request).use(response =>
      response.body.compile.toVector.map(bytes => (response.status, new String(bytes.toArray, "UTF-8").take(500)))
    ).timeout(30.seconds).unsafeRunSync()
    if (status != Status.Ok) println(s"Non-200 body was:\n$body")
    status must_== Status.Ok
  }

  def path(url: String): Uri = Uri.unsafeFromString(s"http://localhost:${server.address.getPort}$url")

  def maybeCreateJsonFile() = if (!JsonFile.exists) {
    val exampleJson =
      """
        |[
        |  {
        |    "label": "bedroom1-sensor-1",
        |    "data": [
        |      {
        |        "x": 1507709610000,
        |        "y": "NaN"
        |      },
        |      {
        |        "x": 1507709640000,
        |        "y": "+2.2062500000E01"
        |      },
        |      {
        |        "x": 1507709680000,
        |        "y": "+2.2262500000E01"
        |      }
        |    ]
        |  }
        |]
      """.stripMargin

    val writer = new BufferedWriter(new FileWriter(JsonFile.file))
    writer.write(exampleJson)
    writer.close()
  }

  def maybeCreateFile(filename: String) = {
    val file = new File(s"${Files.path}/$filename")
    if (!file.exists()) {
      val writer = new BufferedWriter(new FileWriter(file))
      writer.close()
    }
  }

  override def afterAll(): Unit = (stopClient *> stopServer).unsafeRunSync()

}
