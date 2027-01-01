package bad.robot.temperature

import cats.effect.unsafe.implicits.global
import cats.effect.{ExitCode, IO}
import org.specs2.mutable.Specification

class MainTest extends Specification {

  "Asking for the version or help succeeds" >> {
    List("-v", "--version", "-h", "--help").map(option => Main.run(List(option)).unsafeRunSync()) must contain(be_==(ExitCode.Success)).forall
  }

  "An invalid option is an error" >> {
    Main.run(List("--nonsense")).unsafeRunSync() must_== ExitCode.Error
  }

  "An invalid mode in the config file is an error" >> {
    CommandLineHelp.printConfigError("nonsense").unsafeRunSync() must_== ExitCode.Error
  }

  "Creating a config file succeeds, unless there already is one" >> {
    CommandLineHelp.exitAfterInit(IO.pure(true)).unsafeRunSync() must_== ExitCode.Success
    CommandLineHelp.exitAfterInit(IO.pure(false)).unsafeRunSync() must_== ExitCode.Error
  }

}
