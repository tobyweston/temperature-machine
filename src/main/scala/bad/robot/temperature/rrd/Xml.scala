package bad.robot.temperature.rrd

import java.io.{BufferedWriter, File, FileWriter}
import java.nio.file.StandardCopyOption.REPLACE_EXISTING

import bad.robot.temperature.{FileOps, Files, JsonOps, encode}
import bad.robot.temperature.rrd.ChartJson._
import org.rrd4j.ConsolFun._
import org.rrd4j.core.{FetchData, RrdDb}
import bad.robot.temperature.Files._
import scala.jdk.CollectionConverters._
import scala.xml.{Elem, XML}

case class Xml(xml: Elem) {
  def exportXml(filename: String) = {
    XML.save(Files.path / filename, xml)
  }

  def exportJson(filename: String) = {
    // the file may be being served, so swap in a complete one rather than overwriting it
    val file = Files.path / filename
    val partial = Files.path / s"$filename.part"
    val writer = new BufferedWriter(new FileWriter(partial))
    try writer.write(toJson()) finally writer.close()
    java.nio.file.Files.move(partial.toPath, file.toPath, REPLACE_EXISTING)
  }

  def toJson(): String = {
    val series = parse(xml)
    encode(series).spaces2ps
  }

}

object Xml {
  def apply(start: Seconds, end: Seconds, hosts: List[Host], file: File = RrdFile.file): Xml = {
    val database = RrdDb.of(file.getAbsolutePath)
    val request = database.createFetchRequest(AVERAGE, start, end)
    val sensors = for {
      host   <- hosts
      sensor <- 1 to RrdFile.MaxSensors
    } yield {
      s"${host.name}-sensor-$sensor"
    }
    request.setFilter(nonEmpty(sensors, request.fetchData()).asJava)
    val data = request.fetchData()
    val xml = data.exportXml()
    database.close()
    new Xml(XML.loadString(xml))
  }

  /** goes by what's recorded, as after a restart we don't yet know which sensors have been updated */
  private def nonEmpty(sensors: List[String], data: FetchData): Set[String] = {
    sensors.filter(sensor => data.getValues(sensor).exists(!_.isNaN)).toSet
  }

}