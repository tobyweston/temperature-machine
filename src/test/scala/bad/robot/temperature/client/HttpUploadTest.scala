package bad.robot.temperature.client

import cats.effect.unsafe.implicits.global
import java.net.InetAddress

import bad.robot.temperature.rrd.{Host, Seconds}
import bad.robot.temperature.{IpAddress, Measurement, SensorReading, Temperature, UnexpectedError, jsonEncoder}
import cats.data.NonEmptyList
import cats.effect.{IO, Resource}
import org.http4s.Method.PUT
import org.http4s.client.{Client => Http4sClient}
import org.http4s.dsl.io._
import org.http4s.{EntityDecoder, Request}
import org.specs2.mutable.Specification
import org.typelevel.ci._

class HttpUploadTest extends Specification {

  "Ip address pre-check" >> {
    IpAddress.currentIpAddress.size must be_>(0)
  }
  
  "Encode a measurement for the wire" >> {
    def encodeMessageViaEntityEncoder(measurement: Measurement): String = {
      val request = Request[IO](PUT).withEntity(measurement)(jsonEncoder[Measurement])
      EntityDecoder.decodeText(request).unsafeRunSync()
    }

    val measurement = Measurement(Host("example"), Seconds(1509221361), List(SensorReading("28-0115910f5eff", Temperature(19.75))))
    encodeMessageViaEntityEncoder(measurement) must_== """|{
                                                          |  "host" : {
                                                          |    "name" : "example",
                                                          |    "utcOffset" : null,
                                                          |    "timezone" : null
                                                          |  },
                                                          |  "seconds" : 1509221361,
                                                          |  "sensors" : [
                                                          |    {
                                                          |      "name" : "28-0115910f5eff",
                                                          |      "temperature" : {
                                                          |        "celsius" : 19.75
                                                          |      }
                                                          |    }
                                                          |  ]
                                                          |}""".stripMargin
  }
  
  "Error response from server" >> {
    val measurement = Measurement(Host("example"), Seconds(1509221361), List(SensorReading("28-0115910f5eff", Temperature(19.75))))
    
    val client = Http4sClient[IO](_ => Resource.eval(InternalServerError("I'm an error")))

    val upload = HttpUpload(InetAddress.getLoopbackAddress, client)
    val value = upload.write(measurement)
    value must beLeft.like {
      case UnexpectedError("""Failed to PUT temperature data to http://127.0.0.1:11900/temperature, response was 500 Internal Server Error: Right(I'm an error)""") => ok
    }
  }
  
  "Request has headers" >> {
    val measurement = Measurement(Host("example"), Seconds(1509221361), List(SensorReading("28-0115910f5eff", Temperature(19.75))))
    
    var headers = List[String]()
    
    val client = Http4sClient[IO](request => {
      headers = request.headers.headers.map(_.name.toString)
      Resource.eval(Ok())
    })

    val upload = HttpUpload(InetAddress.getLoopbackAddress, client)
    upload.write(measurement)
    
    headers must containTheSameElementsAs(List(
      "Content-Type",
      "X-Forwarded-For",
      "Content-Length"
    ))
  }

  "Looks up the address for each upload, as the network can come up (or change) after starting" >> {
    val measurement = Measurement(Host("example"), Seconds(1509221361), List(SensorReading("28-0115910f5eff", Temperature(19.75))))

    var forwardedFor = List[Option[String]]()

    val client = Http4sClient[IO](request => {
      forwardedFor = forwardedFor :+ request.headers.get(ci"X-Forwarded-For").map(_.head.value)
      Resource.eval(Ok())
    })

    var addresses: NonEmptyList[Option[InetAddress]] = NonEmptyList.one(None)
    val upload = HttpUpload(InetAddress.getLoopbackAddress, client, () => addresses)

    upload.write(measurement) must beRight
    addresses = NonEmptyList.of("10.0.1.7", "10.0.1.8").map(ip => Some(InetAddress.getByName(ip)))
    upload.write(measurement) must beRight

    forwardedFor must_== List(None, Some("10.0.1.7, 10.0.1.8"))
  }
}
