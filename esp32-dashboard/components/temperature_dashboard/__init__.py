import esphome.codegen as cg
from esphome.components import http_request, socket, time as time_, touchscreen
from esphome.components.lvgl.defines import add_lv_use
from esphome.components.lvgl.lv_validation import lv_font
import esphome.config_validation as cv
from esphome.const import CONF_ID, CONF_TIME_ID, CONF_URL

DEPENDENCIES = ["lvgl", "http_request", "touchscreen", "time"]
AUTO_LOAD = ["json", "socket"]

CONF_ROOMS = "rooms"

dashboard_ns = cg.esphome_ns.namespace("dashboard")
Dashboard = dashboard_ns.class_("Dashboard", cg.Component)


def _needs(config):
    # LVGL only builds in what something has asked for
    add_lv_use("label")
    for size in (12, 14, 18, 24, 32, 40):
        lv_font(f"montserrat_{size}")
    # for finding the server
    return socket.consume_sockets(1, "temperature_dashboard", socket.SocketType.UDP)(config)


CONFIG_SCHEMA = cv.All(
    cv.Schema(
        {
            cv.GenerateID(): cv.declare_id(Dashboard),
            cv.GenerateID(http_request.CONF_HTTP_REQUEST_ID): cv.use_id(
                http_request.HttpRequestComponent
            ),
            cv.GenerateID(touchscreen.CONF_TOUCHSCREEN_ID): cv.use_id(
                touchscreen.Touchscreen
            ),
            cv.GenerateID(CONF_TIME_ID): cv.use_id(time_.RealTimeClock),
            cv.Required(CONF_URL): cv.url,
            cv.Optional(CONF_ROOMS, default=[]): cv.ensure_list(cv.string_strict),
        }
    ).extend(cv.COMPONENT_SCHEMA),
    _needs,
)


async def to_code(config):
    var = cg.new_Pvariable(config[CONF_ID])
    await cg.register_component(var, config)
    cg.add(var.set_http(await cg.get_variable(config[http_request.CONF_HTTP_REQUEST_ID])))
    cg.add(var.set_touchscreen(await cg.get_variable(config[touchscreen.CONF_TOUCHSCREEN_ID])))
    cg.add(var.set_clock(await cg.get_variable(config[CONF_TIME_ID])))
    cg.add(var.set_url(config[CONF_URL].rstrip("/")))
    for room in config[CONF_ROOMS]:
        cg.add(var.give_colour(room))
