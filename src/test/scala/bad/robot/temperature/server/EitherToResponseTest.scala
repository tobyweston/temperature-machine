package bad.robot.temperature.server

import cats.effect.unsafe.implicits.global
import bad.robot.temperature._
import org.http4s.dsl.io._
import org.specs2.mutable.Specification


class EitherToResponseTest extends Specification {

  val okResponse = (_: Any) => Ok()

  "Error mappings" >> {
    Left(CrcFailure()).toHttpResponse(okResponse).unsafeRunSync().status                    must_== InternalServerError
    Left(SensorError("???")).toHttpResponse(okResponse).unsafeRunSync().status              must_== InternalServerError
    Left(UnexpectedError("???")).toHttpResponse(okResponse).unsafeRunSync().status          must_== InternalServerError
    Left(FailedToFindFile("???")).toHttpResponse(okResponse).unsafeRunSync().status         must_== NotFound
    Left(FileError(new Exception("???"))).toHttpResponse(okResponse).unsafeRunSync().status must_== InternalServerError
  }

  "Success mapping" >> {
    Right("Well done").toHttpResponse(okResponse).unsafeRunSync().status must_== Ok
  }
}
