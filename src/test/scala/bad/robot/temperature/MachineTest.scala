package bad.robot.temperature

import java.io.File
import java.nio.file.Files

import org.specs2.mutable.Specification

class MachineTest extends Specification {

  private val home = new File(sys.props("java.io.tmpdir"))

  private def root(files: (String, String)*): File = {
    val folder = Files.createTempDirectory("machine-test")
    files.foreach { case (path, content) =>
      val file = folder.resolve(path)
      Files.createDirectories(file.getParent)
      Files.write(file, content.getBytes("UTF-8"))
    }
    folder.toFile
  }

  "Reads what a Raspberry Pi says about itself" >> {
    val machine = Machine.read(root(
      "etc/os-release" -> "PRETTY_NAME=\"Raspbian GNU/Linux 13 (trixie)\"\nNAME=\"Raspbian GNU/Linux\"\nVERSION_ID=\"13\"\n",
      "proc/device-tree/model" -> "Raspberry Pi Zero W Rev 1.1\u0000",
      "proc/uptime" -> "3542400.52 3200000.10\n",
      "proc/loadavg" -> "0.62 0.55 0.51 1/123 4567\n",
      "proc/meminfo" -> "MemTotal:         437000 kB\nMemFree:           50000 kB\nMemAvailable:     200000 kB\n",
      "sys/class/thermal/thermal_zone0/temp" -> "44388\n"
    ), home)

    machine.os must_== "Raspbian GNU/Linux 13 (trixie)"
    machine.model must beSome("Raspberry Pi Zero W Rev 1.1")
    machine.uptime must beSome(3542400L)
    machine.load must beSome(List(0.62, 0.55, 0.51))
    machine.memory must beSome(Used(237000L * 1024, 437000L * 1024))
    machine.cpuTemperature must beSome(44.388)
  }

  "Leaves out what isn't there" >> {
    val machine = Machine.read(root(), home)
    machine.os must startWith(sys.props("os.name"))
    List(machine.model, machine.uptime, machine.load, machine.memory, machine.cpuTemperature).flatten must beEmpty
  }

  "Leaves out what it can't make sense of" >> {
    val machine = Machine.read(root("proc/uptime" -> "?", "proc/loadavg" -> "0.1", "proc/meminfo" -> "MemTotal: lots"), home)
    List(machine.uptime, machine.load, machine.memory).flatten must beEmpty
  }

  "Knows about the disk and Java wherever it runs" >> {
    val machine = Machine.read(root(), home)
    machine.disk must beSome[Used].which(disk => disk.used must be_>(0L) and (disk.used must be_<=(disk.total)))
    machine.java.memory.used must be_>(0L)
  }
}
