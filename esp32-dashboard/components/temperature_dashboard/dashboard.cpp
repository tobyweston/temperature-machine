#include "dashboard.h"

#include "esphome/components/json/json_util.h"
#include "esphome/components/network/util.h"
#include "esphome/core/application.h"
#include "esphome/core/hal.h"
#include "esphome/core/log.h"

#ifdef USE_WIFI
#include "esphome/components/wifi/wifi_component.h"
#endif

#include <algorithm>
#include <cmath>

namespace esphome::dashboard {

static const char *const TAG = "dashboard";

static const int WIDTH = 320, HEIGHT = 240;

// the web page's dark colours, in the same order. Rooms after the eighth are grey
static const uint32_t COLOURS[] = {0x338ced, 0xe76624, 0x00a888, 0xd28e05, 0xe24d8b, 0x0aac23, 0x9887ef, 0xeb6263};
static const uint32_t GREY = 0x7d7d7d;
static const uint32_t INK = 0xefefef, INK_2 = 0xa6a6a6, TILE = 0x1b1b1b, BUTTON = 0x242424, LINE = 0x303030, ALERT = 0xf08a8a;

static const uint32_t LIVE_EVERY = 10 * 1000;
// nothing else can happen while it waits for a server that isn't there, such as going to the settings to put it right
static const uint32_t LOST_EVERY = 30 * 1000;
static const uint32_t GIVE_UP_AFTER = 15 * 1000;
static const uint32_t READ_FOR = 20;
// rooms can go a minute without reporting when all's well, and the server drops them after five
static const uint32_t STALE_AFTER = 3 * 60 * 1000;
static const uint32_t HOME_AFTER = 2 * 60 * 1000;
static const uint32_t RETRY_HISTORY_AFTER = 60 * 1000;
static const uint32_t HOLD_TO_CALIBRATE = 6 * 1000;
static const uint32_t HINT_AFTER = 800;
static const uint32_t HOLD_FOR_SETTINGS = 2 * 1000;
static const uint32_t CALIBRATION_TIMEOUT = 60 * 1000;
static const uint32_t LET_GO_AFTER = 150;
static const uint32_t FIND_FOR = 5 * 1000;
static const uint32_t SHOW_CONNECTED_FOR = 1500;
// how temperature-machines find their server, see DiscoveryServer.scala
static const char *const FIND_ADDRESS = "255.255.255.255";
static const uint16_t FIND_PORT = 8888;
static const char *const FIND_REQUEST = "SERVER_ADDRESS_REQUEST", *const FIND_RESPONSE = "SERVER_ADDRESS_RESPONSE";
static const size_t LARGEST_LIVE = 32 * 1024;

struct RangeInfo {
  const char *name, *path;
  uint32_t seconds, refresh;
  uint32_t tick;
  const char *tick_format, *read_format;
};
static const RangeInfo INFO[] = {
    {"24h", "/temperature.json", 86400, 5 * 60 * 1000, 6 * 3600, "%H:%M", "%H:%M"},
    {"7d", "/temperature-7-days.json", 7 * 86400, 60 * 60 * 1000, 86400, "%a", "%a %H:%M"},
    {"30d", "/temperature-30-days.json", 30 * 86400, 60 * 60 * 1000, 7 * 86400, "%d %b", "%d %b"},
};

static const int CROSSES[3][2] = {{30, 30}, {WIDTH - 30, 30}, {30, HEIGHT - 30}};

static Dashboard *instance = nullptr;
// from when something opens under a finger, or says it will, until it lets go, so that it doesn't tap that as well
static bool holding = false;

static std::string degrees(float value) {
  if (std::isnan(value)) return "--";
  std::string text = str_sprintf("%.1f", value);
  return (text == "-0.0" ? "0.0" : text) + "\u00B0";
}

static std::string change_text(float value) {
  if (std::isnan(value)) return "";
  std::string text = str_sprintf("%+.1f", value);
  return (text == "+0.0" || text == "-0.0" ? "0.0" : text) + "\u00B0";
}

/** So that room10 comes after room2. */
static bool before(const std::string &a, const std::string &b) {
  size_t i = 0, j = 0;
  while (i < a.size() && j < b.size()) {
    if (isdigit((uint8_t) a[i]) && isdigit((uint8_t) b[j])) {
      unsigned long x = 0, y = 0;
      while (i < a.size() && isdigit((uint8_t) a[i])) x = x * 10 + (a[i++] - '0');
      while (j < b.size() && isdigit((uint8_t) b[j])) y = y * 10 + (b[j++] - '0');
      if (x != y) return x < y;
    } else {
      int x = tolower((uint8_t) a[i++]), y = tolower((uint8_t) b[j++]);
      if (x != y) return x < y;
    }
  }
  return a.size() - i < b.size() - j;
}

static bool is_address(const std::string &text) {
  int parts = 0, digits = 0, value = 0;
  for (char c : text + ".") {
    if (c == '.') {
      if (digits == 0 || value > 255) return false;
      parts++;
      digits = value = 0;
    } else if (isdigit((uint8_t) c) && ++digits <= 3) {
      value = value * 10 + (c - '0');
    } else {
      return false;
    }
  }
  return parts == 4;
}

/** Where the host is in a URL, as its start and length. */
static std::pair<size_t, size_t> host_in(const std::string &url) {
  size_t start = url.find("://") + 3;
  return {start, std::min(url.find_first_of(":/", start), url.size()) - start};
}

static std::string with_host(std::string url, const std::string &host) {
  auto at = host_in(url);
  return url.replace(at.first, at.second, host);
}

const Series *History::find(const std::string &room) const {
  for (auto &series : this->rooms)
    if (series.room == room) return &series;
  return nullptr;
}

void Dashboard::setup() {
  instance = this;
  // it goes with the address it replaced, so that installing with a different one still works
  this->saved_server_ = global_preferences->make_preference<SavedServer>(fnv1_hash("temperature_dashboard_server " + this->url_), true);
  SavedServer server{};
  if (this->saved_server_.load(&server)) {
    server.address[sizeof(server.address) - 1] = 0;
    if (is_address(server.address)) this->url_ = with_host(this->url_, server.address);
  }
  this->saved_ = global_preferences->make_preference<Calibration>(fnv1_hash("temperature_dashboard_touch"), true);
  Calibration calibration;
  if (this->saved_.load(&calibration)) {
    this->calibrated_ = true;
    this->apply_(calibration);
  } else {
    this->calibrating_ = 0;
    this->calibrating_since_ = millis();
  }
}

void Dashboard::dump_config() {
  ESP_LOGCONFIG(TAG, "Dashboard for %s", this->url_.c_str());
  ESP_LOGCONFIG(TAG, "  Touch is %scalibrated", this->calibrated_ ? "" : "not ");
}

void Dashboard::loop() {
  this->touch_();
  this->fetch_();
  if (this->screen_ == Screen::FINDING) this->find_();
  if (this->screen_ == Screen::CONNECTED && millis() - this->screen_since_ > SHOW_CONNECTED_FOR) this->show_(Screen::NONE);

  if (this->calibrating_ < 0 && (!this->open_.empty() || this->page_ > 0 || this->screen_ != Screen::NONE) && lv_display_get_inactive_time(nullptr) > HOME_AFTER) {
    this->open_.clear();
    this->page_ = 0;
    this->show_(Screen::NONE);
  }

  bool stale = false;
  for (auto &room : this->rooms_) stale |= this->stale_(room);
  if (stale != this->was_stale_) {
    this->was_stale_ = stale;
    this->dirty_ = true;
  }

  // redrawing replaces everything, so would lose a tap that's under way
  lv_indev_t *pointer = lv_indev_get_next(nullptr);
  bool pressed = this->down_ || (pointer != nullptr && lv_indev_get_state(pointer) == LV_INDEV_STATE_PRESSED);
  if (this->dirty_ && !pressed) {
    this->dirty_ = false;
    this->draw_();
  }
}

// ---- fetching

bool Dashboard::due_(Range range) const {
  auto &history = this->history_[range];
  if (!history.tried) return true;
  uint32_t wait = history.status == History::LOADED ? INFO[range].refresh : RETRY_HISTORY_AFTER;
  return millis() - history.tried_at > wait;
}

void Dashboard::fetch_() {
  if (this->screen_ == Screen::CHECKING && this->fetching_ != NOTHING && this->fetching_ != TRIAL) this->abandon_();
  if (this->fetching_ == NOTHING) {
    if (this->screen_ != Screen::NONE) {
      // once it's had a chance to say so
      if (this->screen_ == Screen::CHECKING && millis() - this->screen_since_ > 100) {
        if (network::is_connected()) this->begin_(TRIAL);
        else this->show_(Screen::NOT_THERE);
      }
      return;
    }
    if (!network::is_connected()) {
      this->online_ = false;
      if (this->last_live_ == 0 || millis() - this->last_live_ > LIVE_EVERY) {
        this->last_live_ = millis();
        this->lost_();
      }
      return;
    }
    if (this->touched_) return;
    uint32_t every = this->failures_ >= 2 ? LOST_EVERY : this->heard_ ? LIVE_EVERY : 2000;
    if (!this->online_ || millis() - this->last_live_ > every) {
      this->online_ = true;
      this->begin_(LIVE);
    } else if (this->failures_ == 0 && this->heard_) {
      // the longer ranges are only wanted once someone's looking
      if (!this->open_.empty() && this->due_(this->range_)) this->begin_(this->range_);
      else if (this->due_(DAY)) this->begin_(DAY);
    }
    return;
  }

  uint32_t now = millis();
  if (!this->reading_) {
    auto progress = this->response_->poll();
    if (progress == http_request::HttpRequestProgress::HTTP_REQUEST_PROGRESS_PENDING) {
      if (now - this->fetch_started_ > GIVE_UP_AFTER) this->finish_(false);
      return;
    }
    if (progress == http_request::HttpRequestProgress::HTTP_REQUEST_PROGRESS_FAILED || this->response_->status_code != 200) {
      this->finish_(false);
      return;
    }
    this->reading_ = true;
    this->last_data_ = now;
  }

  // take what's already arrived, but never wait for more by going round faster, as that starves the Wi-Fi
  static uint8_t buffer[2048];
  uint32_t started = millis();
  int length;
  do {
    length = this->response_->read_available(buffer, sizeof(buffer));
    if (length <= 0) break;
    this->last_data_ = millis();
    if (this->fetching_ < LIVE) {
      this->reader_->read((const char *) buffer, length);
    } else if (this->body_.size() + length <= LARGEST_LIVE) {
      this->body_.append((const char *) buffer, length);
    } else {
      ESP_LOGW(TAG, "Too many readings to fit in memory");
      this->finish_(false);
      return;
    }
  } while (!this->response_->is_read_complete() && millis() - started < READ_FOR);
  if (length < 0 || millis() - this->last_data_ > GIVE_UP_AFTER) this->finish_(false);
  else if (this->response_->is_read_complete()) this->finish_(true);
}

void Dashboard::begin_(int8_t what) {
  this->fetching_ = what;
  this->fetch_started_ = millis();
  this->reading_ = false;
  std::string url = what == TRIAL ? with_host(this->url_, this->trying_) : this->url_;
  if (what >= LIVE) {
    if (what == LIVE) this->last_live_ = millis();
    url += "/temperatures";
    this->body_.clear();
  } else {
    url += INFO[what].path;
    this->history_[what].tried = true;
    this->history_[what].tried_at = millis();
    this->received_.clear();
    this->reader_ = std::make_unique<HistoryReader>(INFO[what].seconds, [this](const Series &series) { this->received_.push_back(series); });
  }
  this->response_ = this->http_->begin(url.c_str(), "GET", "", {}, {}, this->http_->get_timeout());
  if (this->response_ == nullptr) this->finish_(false);
}

void Dashboard::abandon_() {
  if (this->response_) this->response_->end();
  this->response_.reset();
  if (this->fetching_ < LIVE) this->history_[this->fetching_].tried = false;
  this->fetching_ = NOTHING;
  this->reader_.reset();
  this->received_ = {};
  std::string().swap(this->body_);
}

void Dashboard::finish_(bool ok) {
  int8_t what = this->fetching_;
  int status = this->response_ ? this->response_->status_code : 0;
  size_t size = this->response_ ? this->response_->get_bytes_read() : 0;
  if (this->response_) this->response_->end();
  this->response_.reset();
  this->fetching_ = NOTHING;

  if (what == TRIAL) {
    // it might have been given up on
    if (this->screen_ == Screen::CHECKING) {
      if (ok && this->live_(this->body_)) {
        this->use_(this->trying_, true);
        this->show_(Screen::CONNECTED);
      } else {
        ESP_LOGW(TAG, "No temperature-machine at %s, status %d", this->trying_.c_str(), status);
        this->show_(Screen::NOT_THERE);
      }
    }
    std::string().swap(this->body_);
    return;
  }

  if (what == LIVE) {
    if (ok && this->live_(this->body_)) {
      this->failures_ = 0;
      this->heard_ = true;
      if (this->clock_->now().is_valid()) this->last_heard_ = this->clock_->timestamp_now();
      this->dirty_ = true;
    } else {
      ESP_LOGW(TAG, "Couldn't get the temperatures, status %d", status);
      this->lost_();
    }
    std::string().swap(this->body_);
    return;
  }

  auto &history = this->history_[what];
  if (ok && this->reader_->finish()) {
    history.status = History::LOADED;
    history.rooms = std::move(this->received_);
    history.start = this->reader_->start();
    for (auto &series : history.rooms) this->room_(series.room);
    ESP_LOGI(TAG, "Read %u KB of history for %s in %u ms", (unsigned) (size / 1024), INFO[what].name, (unsigned) (millis() - this->fetch_started_));
  } else {
    ESP_LOGW(TAG, "Couldn't get the history for %s, status %d", INFO[what].name, status);
    // what we already have is better than nothing
    if (history.status != History::LOADED) history.status = status == 404 ? History::MISSING : History::FAILED;
  }
  this->received_ = {};
  this->reader_.reset();
  this->dirty_ = true;
}

bool Dashboard::live_(const std::string &body) {
  return json::parse_json(body, [this](JsonObject root) -> bool {
    if (!root["measurements"].is<JsonArray>()) return false;
    // the server leaves out rooms it hasn't heard from in five minutes
    for (auto &room : this->rooms_) room.reporting = false;
    JsonArray measurements = root["measurements"];
    for (JsonObject measurement : measurements) {
      const char *name = measurement["host"]["name"];
      if (name == nullptr) continue;
      Room *room = this->room_(name);
      room->reporting = true;
      int64_t seconds = measurement["seconds"] | (int64_t) 0;
      if (seconds != room->seconds || room->changed_at == 0) room->changed_at = millis();
      room->seconds = seconds;
      room->sensors = room->working = 0;
      float sum = 0;
      JsonArray sensors = measurement["sensors"];
      for (JsonObject sensor : sensors) {
        room->sensors++;
        // it's null when the sensor can't be read
        JsonVariant celsius = sensor["temperature"]["celsius"];
        if (!celsius.is<float>()) continue;
        room->working++;
        sum += celsius.as<float>();
      }
      room->now = room->working > 0 ? sum / room->working : NAN;
    }
    return true;
  });
}

void Dashboard::lost_() {
  // one missed reading isn't worth mentioning, but after that, don't let old temperatures pass for current ones
  if (this->failures_ < 255) this->failures_++;
  if (this->failures_ == 2) this->dirty_ = true;
}

// ---- settings

void Dashboard::show_(Screen screen) {
  this->screen_ = screen;
  this->screen_since_ = millis();
  holding = this->touched_;
  this->finder_.reset();
  this->asked_at_ = 0;
  this->dirty_ = true;
}

std::string Dashboard::server_() const {
  auto at = host_in(this->url_);
  return this->url_.substr(at.first, at.second);
}

/** Asks everything on the network, and waits for the server to answer. */
void Dashboard::find_() {
  uint32_t now = millis();
  if (now - this->screen_since_ > FIND_FOR) {
    this->show_(Screen::NOT_FOUND);
    return;
  }
  if (!network::is_connected()) return;

  if (this->finder_ == nullptr) {
    this->finder_ = socket::socket(AF_INET, SOCK_DGRAM, 0);
    int yes = 1;
    if (this->finder_ == nullptr || this->finder_->setblocking(false) != 0 ||
        this->finder_->setsockopt(SOL_SOCKET, SO_BROADCAST, &yes, sizeof(yes)) != 0) {
      ESP_LOGW(TAG, "Couldn't look for the server");
      this->show_(Screen::NOT_FOUND);
      return;
    }
  }

  // either message can get lost
  if (this->asked_at_ == 0 || now - this->asked_at_ > 1000) {
    this->asked_at_ = now;
    struct sockaddr_in to {};
    to.sin_family = AF_INET;
    to.sin_port = htons(FIND_PORT);
    to.sin_addr.s_addr = inet_addr(FIND_ADDRESS);
    this->finder_->sendto(FIND_REQUEST, strlen(FIND_REQUEST), 0, (struct sockaddr *) &to, sizeof(to));
  }

  char answer[32];
  struct sockaddr_in from {};
  socklen_t from_size = sizeof(from);
  auto length = this->finder_->recvfrom(answer, sizeof(answer), (struct sockaddr *) &from, &from_size);
  if (length <= 0 || std::string(answer, length) != FIND_RESPONSE) return;
  auto *parts = (const uint8_t *) &from.sin_addr.s_addr;
  this->trying_ = str_sprintf("%u.%u.%u.%u", parts[0], parts[1], parts[2], parts[3]);
  ESP_LOGI(TAG, "Found a server at %s", this->trying_.c_str());
  this->show_(Screen::FOUND);
}

void Dashboard::check_(const std::string &address) {
  this->trying_ = address;
  this->show_(Screen::CHECKING);
}

void Dashboard::use_(const std::string &address, bool answered) {
  bool moved = address != this->server_();
  this->url_ = with_host(this->url_, address);
  SavedServer server{};
  strncpy(server.address, address.c_str(), sizeof(server.address) - 1);
  this->saved_server_.save(&server);
  global_preferences->sync();
  ESP_LOGI(TAG, "Using the server at %s", address.c_str());

  this->failures_ = 0;
  if (answered) {
    this->heard_ = true;
    this->last_live_ = millis();
    if (this->clock_->now().is_valid()) this->last_heard_ = this->clock_->timestamp_now();
  }
  if (!moved && answered) return;
  // what we know came from the old one
  if (!answered) {
    this->heard_ = false;
    this->last_heard_ = 0;
  }
  this->rooms_.erase(std::remove_if(this->rooms_.begin(), this->rooms_.end(), [&](const Room &room) { return !answered || !room.reporting; }), this->rooms_.end());
  for (auto &history : this->history_) history = History();
}

// ---- rooms

Room *Dashboard::room_(const std::string &name) {
  for (auto &room : this->rooms_)
    if (room.name == name) return &room;
  Room room;
  room.name = name;
  room.colour = this->colour_(name);
  auto at = std::find_if(this->rooms_.begin(), this->rooms_.end(), [&](const Room &other) { return before(name, other.name); });
  return &*this->rooms_.insert(at, room);
}

uint32_t Dashboard::colour_(const std::string &name) {
  auto at = std::find(this->colour_order_.begin(), this->colour_order_.end(), name);
  size_t slot = at - this->colour_order_.begin();
  if (at == this->colour_order_.end()) this->colour_order_.push_back(name);
  return slot < sizeof(COLOURS) / sizeof(COLOURS[0]) ? COLOURS[slot] : GREY;
}

bool Dashboard::stale_(const Room &room) const {
  return room.reporting && this->failures_ == 0 && millis() - room.changed_at > STALE_AFTER;
}

/** What's wrong with a room, or nothing. Brief ones have to fit beside a temperature. */
std::string Dashboard::problem_(const Room &room, bool brief) const {
  if (!room.reporting) {
    auto *series = this->history_[DAY].find(room.name);
    if (series == nullptr || series->last_seen == 0) return "Offline";
    return (brief ? "Since " : "Offline since ") + this->time_(series->last_seen, "%H:%M");
  }
  if (this->stale_(room)) return brief ? "Stopped" : "Not updating";
  if (room.working == 0) return brief ? "No sensor" : "Sensor not working";
  if (room.working < room.sensors) return str_sprintf(brief ? "%d of %d ok" : "%d of %d working", room.working, room.sensors);
  return "";
}

/** How much a room has changed in the past hour. */
float Dashboard::change_(const Room &room) const {
  auto *series = this->history_[DAY].find(room.name);
  if (series == nullptr || !room.reporting) return NAN;
  int then = POINTS - 1 - 3600 * POINTS / 86400;
  for (int offset : {0, -1, 1})
    if (!std::isnan(series->at(then + offset))) return room.now - series->at(then + offset);
  return NAN;
}

std::string Dashboard::time_(int64_t seconds, const char *format) const { return ESPTime::from_epoch_local(seconds).strftime(format); }

// ---- drawing

static lv_obj_t *box(lv_obj_t *parent, int x, int y, int width, int height, uint32_t colour = 0, bool filled = false) {
  lv_obj_t *obj = lv_obj_create(parent);
  lv_obj_remove_style_all(obj);
  lv_obj_set_pos(obj, x, y);
  lv_obj_set_size(obj, width, height);
  lv_obj_set_scrollable(obj, false);
  lv_obj_set_clickable(obj, false);
  if (filled) {
    lv_obj_set_style_bg_color(obj, lv_color_hex(colour), LV_PART_MAIN);
    lv_obj_set_style_bg_opa(obj, LV_OPA_COVER, LV_PART_MAIN);
  }
  return obj;
}

static lv_obj_t *text(lv_obj_t *parent, const std::string &words, const lv_font_t *font, uint32_t colour, lv_align_t align, int x, int y) {
  lv_obj_t *label = lv_label_create(parent);
  lv_label_set_text(label, words.c_str());
  lv_obj_set_style_text_font(label, font, LV_PART_MAIN);
  lv_obj_set_style_text_color(label, lv_color_hex(colour), LV_PART_MAIN);
  lv_obj_align(label, align, x, y);
  return label;
}

static lv_obj_t *button(lv_obj_t *parent, int x, int y, int width, int height, uint32_t colour, lv_event_cb_t clicked, int which) {
  lv_obj_t *obj = box(parent, x, y, width, height, colour, true);
  lv_obj_set_style_radius(obj, 8, LV_PART_MAIN);
  lv_obj_set_style_bg_color(obj, lv_color_hex(0x3a3a3a), (lv_style_selector_t) LV_PART_MAIN | (lv_style_selector_t) LV_STATE_PRESSED);
  lv_obj_set_clickable(obj, true);
  lv_obj_set_ext_click_area(obj, 3);  // so there are no gaps between them
  lv_obj_add_event_cb(obj, clicked, LV_EVENT_CLICKED, (void *) (intptr_t) which);
  return obj;
}

static void key(lv_obj_t *parent, uint32_t colour, int x, int y) {
  lv_obj_set_style_radius(box(parent, x, y, 12, 4, colour, true), 2, LV_PART_MAIN);
}

/** A finger that flickers would otherwise tap twice, the second time on whatever the first one opened. */
static bool again() {
  static uint32_t last = 0;
  bool too_soon = holding || (last != 0 && millis() - last < 300);
  if (!too_soon) last = millis();
  return too_soon;
}

static int clicked(lv_event_t *event) { return (int) (intptr_t) lv_event_get_user_data(event); }

/** What draw_line_ needs, which belongs to the object it draws on. */
struct Line {
  Series series;  // a copy, as newer history can arrive before this is redrawn
  lv_color_t colour;
  float low, high;  // the temperatures at the bottom and top
  int every;        // how many points to average together
  int picked;
};

void Dashboard::draw_line_(lv_event_t *event) {
  auto *line = (Line *) lv_event_get_user_data(event);
  if (lv_event_get_code(event) == LV_EVENT_DELETE) {
    delete line;
    return;
  }
  auto *obj = (lv_obj_t *) lv_event_get_target(event);
  lv_layer_t *layer = lv_event_get_layer(event);
  lv_area_t area;
  lv_obj_get_coords(obj, &area);
  int width = lv_area_get_width(&area) - 1, height = lv_area_get_height(&area) - 1;
  auto x = [&](float point) { return area.x1 + point * width / (POINTS - 1); };
  auto y = [&](float value) { return area.y1 + (line->high - value) / (line->high - line->low) * height; };

  lv_draw_line_dsc_t pen;
  lv_draw_line_dsc_init(&pen);
  pen.color = line->colour;
  pen.width = 2;
  pen.round_start = pen.round_end = 1;

  bool down = false;
  lv_point_precise_t last{};
  for (int i = 0; i < POINTS; i += line->every) {
    float sum = 0;
    int count = 0;
    for (int j = i; j < i + line->every && j < POINTS; j++) {
      float value = line->series.at(j);
      if (std::isnan(value)) continue;
      sum += value;
      count++;
    }
    if (count == 0) {
      down = false;
      continue;
    }
    lv_point_precise_t next;
    next.x = (lv_value_precise_t) lroundf(x(i + (line->every - 1) / 2.0f));
    next.y = (lv_value_precise_t) lroundf(y(sum / count));
    // a point with gaps either side still deserves a dot
    pen.p1 = down ? last : next;
    pen.p2 = next;
    if (!down) pen.p2.x += 1;
    lv_draw_line(layer, &pen);
    last = next;
    down = true;
  }

  if (line->picked >= 0) {
    pen.color = lv_color_hex(INK);
    pen.width = 1;
    pen.p1.x = pen.p2.x = (lv_value_precise_t) lroundf(x(line->picked));
    pen.p1.y = area.y1;
    pen.p2.y = area.y2;
    lv_draw_line(layer, &pen);
    float value = line->series.at(line->picked);
    if (!std::isnan(value)) {
      lv_draw_rect_dsc_t dot;
      lv_draw_rect_dsc_init(&dot);
      dot.radius = LV_RADIUS_CIRCLE;
      dot.bg_color = line->colour;
      dot.border_color = lv_color_black();
      dot.border_width = 2;
      int cx = lroundf(x(line->picked)), cy = lroundf(y(value));
      lv_area_t circle{cx - 6, cy - 6, cx + 6, cy + 6};
      lv_draw_rect(layer, &dot, &circle);
    }
  }
}

static void line_(lv_obj_t *obj, lv_event_cb_t draw, Line *line) {
  lv_obj_add_event_cb(obj, draw, LV_EVENT_DRAW_MAIN, line);
  lv_obj_add_event_cb(obj, draw, LV_EVENT_DELETE, line);
}

/** An arrow that points left, or right. */
static void arrow(lv_obj_t *parent, int x, int y, bool right = false) {
  for (bool upper : {true, false}) {
    lv_obj_t *half = box(parent, x, y + (upper ? 0 : 8), 10, 9);
    lv_obj_add_event_cb(half, [](lv_event_t *event) {
      lv_area_t area;
      lv_obj_get_coords((lv_obj_t *) lv_event_get_target(event), &area);
      bool rising = clicked(event) != 0;
      lv_draw_line_dsc_t pen;
      lv_draw_line_dsc_init(&pen);
      pen.color = lv_color_hex(INK_2);
      pen.width = 2;
      pen.p1.x = area.x1 + (rising ? 9 : 1);
      pen.p2.x = area.x1 + (rising ? 1 : 9);
      pen.p1.y = area.y1;
      pen.p2.y = area.y2;
      lv_draw_line(lv_event_get_layer(event), &pen);
    }, LV_EVENT_DRAW_MAIN, (void *) (intptr_t) (upper != right));
  }
}

void Dashboard::draw_() {
  this->typed_label_ = this->typed_cursor_ = this->save_ = nullptr;
  lv_obj_t *screen = lv_screen_active();
  lv_obj_clean(screen);
  lv_obj_set_style_bg_color(screen, lv_color_black(), LV_PART_MAIN);
  lv_obj_set_style_bg_opa(screen, LV_OPA_COVER, LV_PART_MAIN);
  lv_obj_set_scrollable(screen, false);
  lv_obj_t *root = box(screen, 0, 0, WIDTH, HEIGHT);

  if (this->calibrating_ >= 0) {
    this->draw_calibration_(root);
    return;
  }
  if (this->screen_ != Screen::NONE) {
    if (this->screen_ == Screen::TYPING) this->draw_typing_(root);
    else this->draw_settings_(root);
    return;
  }
  if (!this->open_.empty()) {
    for (auto &room : this->rooms_)
      if (room.name == this->open_) {
        this->draw_room_(root, room);
        return;
      }
    this->open_.clear();
  }
  this->draw_rooms_(root);
}

void Dashboard::draw_rooms_(lv_obj_t *parent) {
  static const int EDGE = 6, GAP_BETWEEN = 5;
  bool lost = this->failures_ >= 2;
  int top = EDGE;

  if (this->rooms_.empty()) {
    std::string words = !lost ? (this->heard_ ? "No sensors have reported in the last five minutes" : "Connecting...")
                        : network::is_connected() ? "Can't reach the temperature-machine"
                                                  : "No Wi-Fi";
    lv_obj_t *label = text(parent, words, &lv_font_montserrat_18, lost ? ALERT : INK_2, LV_ALIGN_CENTER, 0, 0);
    lv_obj_set_width(label, WIDTH - 40);
    lv_obj_set_style_text_align(label, LV_TEXT_ALIGN_CENTER, LV_PART_MAIN);
    lv_obj_align(label, LV_ALIGN_CENTER, 0, lost ? -24 : 0);
    if (lost)
      text(button(parent, 60, 158, 200, 44, BUTTON, [](lv_event_t *event) {
             if (!again()) instance->show_(Screen::SETTINGS);
           }, 0), "Settings", &lv_font_montserrat_14, INK, LV_ALIGN_CENTER, 0, 0);
    return;
  }

  if (lost) {
    std::string words = network::is_connected() ? "Connection lost" : "No Wi-Fi";
    if (this->last_heard_ > 0) words += " since " + this->time_(this->last_heard_, "%H:%M");
    lv_obj_t *banner = button(parent, EDGE, top, WIDTH - 2 * EDGE, 30, ALERT, [](lv_event_t *event) {
      if (!again()) instance->show_(Screen::SETTINGS);
    }, 0);
    text(banner, words, &lv_font_montserrat_14, 0x000000, LV_ALIGN_LEFT_MID, 10, 0);
    text(banner, LV_SYMBOL_SETTINGS, &lv_font_montserrat_18, 0x000000, LV_ALIGN_RIGHT_MID, -10, 0);
    top += 30 + GAP_BETWEEN;
  }

  size_t count = this->rooms_.size();
  bool paged = count > 8;
  size_t size = paged ? 6 : 8, pages = (count + size - 1) / size;
  if (this->page_ >= pages) this->page_ = 0;
  size_t first = paged ? this->page_ * size : 0, shown = std::min(size, count - first);
  int columns = count > 4 ? 2 : 1;
  int rows = paged ? 3 : (count + columns - 1) / columns;
  int bottom = HEIGHT - EDGE - (paged ? 40 + GAP_BETWEEN : 0);
  int width = (WIDTH - 2 * EDGE - (columns - 1) * GAP_BETWEEN) / columns;
  int height = (bottom - top - (rows - 1) * GAP_BETWEEN) / rows;

  for (size_t i = 0; i < shown; i++) {
    Room &room = this->rooms_[first + i];
    int x = EDGE + (i % columns) * (width + GAP_BETWEEN), y = top + (i / columns) * (height + GAP_BETWEEN);
    lv_obj_t *tile = button(parent, x, y, width, height, TILE, [](lv_event_t *event) {
      if (again()) return;
      instance->when_let_go_ = [room = instance->rooms_[clicked(event)].name]() {
        instance->open_ = room;
        instance->range_ = DAY;
        instance->picked_ = -1;
        instance->dirty_ = true;
      };
    }, first + i);

    std::string problem = lost ? "" : this->problem_(room, columns == 2);
    bool current = !lost && room.reporting && !this->stale_(room) && room.working > 0;
    std::string now = degrees(lost || room.reporting ? room.now : NAN);
    std::string change = lost ? "" : change_text(this->change_(room));
    auto *series = this->history_[DAY].find(room.name);

    if (columns == 2) {
      int middle = height / 2;
      key(tile, room.colour, 9, middle - 15);
      text(tile, room.name, &lv_font_montserrat_14, INK_2, LV_ALIGN_TOP_LEFT, 27, middle - 22);
      text(tile, now, &lv_font_montserrat_24, current ? INK : GREY, LV_ALIGN_TOP_LEFT, 9, middle - 5);
      text(tile, problem.empty() ? change : problem, &lv_font_montserrat_12, problem.empty() ? INK_2 : ALERT, LV_ALIGN_TOP_RIGHT, -8, middle + 4);
      continue;
    }

    bool roomy = height > 80 && series != nullptr && !std::isnan(series->low);
    int y_name = height / 2 - (roomy ? 30 : 19);
    key(tile, room.colour, 10, y_name + 9);
    text(tile, room.name, roomy ? &lv_font_montserrat_18 : &lv_font_montserrat_14, INK, LV_ALIGN_TOP_LEFT, 28, y_name + (roomy ? 0 : 2));
    std::string detail = !problem.empty() ? problem : lost ? "Last reading" : change.empty() ? "" : change + " past hour";
    text(tile, detail, &lv_font_montserrat_12, problem.empty() ? INK_2 : ALERT, LV_ALIGN_TOP_LEFT, 10, y_name + 23);
    if (roomy) text(tile, degrees(series->low) + " to " + degrees(series->high), &lv_font_montserrat_12, INK_2, LV_ALIGN_TOP_LEFT, 10, y_name + 40);
    text(tile, now, count <= 2 ? &lv_font_montserrat_40 : &lv_font_montserrat_32, current ? INK : GREY, LV_ALIGN_RIGHT_MID, -10, 0);

    // there's no room for the line beside a longer explanation
    if (series != nullptr && !std::isnan(series->low) && (problem.empty() || current)) {
      float spare = std::max(1.0f - (series->high - series->low), 0.0f) / 2;
      int tall = std::min(height - 14, 56);
      line_(box(tile, 124, (height - tall) / 2, count <= 2 ? 66 : 84, tall), draw_line_,
            new Line{*series, lv_color_hex(room.colour), series->low - spare, series->high + spare, 2, -1});
    }
  }

  if (paged) {
    lv_obj_t *next = button(parent, EDGE, HEIGHT - EDGE - 40, WIDTH - 2 * EDGE, 40, BUTTON, [](lv_event_t *event) {
      if (again()) return;
      instance->when_let_go_ = []() {
        instance->page_++;
        instance->dirty_ = true;
      };
    }, 0);
    text(next, str_sprintf("Page %u of %u. Tap for more", (unsigned) this->page_ + 1, (unsigned) pages), &lv_font_montserrat_14, INK, LV_ALIGN_CENTER, 0, 0);
  }
}

void Dashboard::draw_room_(lv_obj_t *parent, Room &room) {
  bool lost = this->failures_ >= 2;
  auto &history = this->history_[this->range_];
  auto *series = history.find(room.name);
  std::string problem = lost ? "Connection lost" : this->problem_(room, false);
  bool current = !lost && room.reporting && !this->stale_(room) && room.working > 0;
  if (series == nullptr) this->picked_ = -1;

  lv_obj_t *back = button(parent, 4, 2, 190, 46, 0x000000, [](lv_event_t *event) {
    if (again()) return;
    instance->open_.clear();
    instance->dirty_ = true;
  }, 0);
  arrow(back, 5, 14);
  std::string note = !problem.empty() ? problem : room.sensors > 1 ? str_sprintf("Average of %d sensors", room.sensors) : "";
  key(back, room.colour, 24, note.empty() ? 21 : 13);
  text(back, room.name, &lv_font_montserrat_18, INK, LV_ALIGN_TOP_LEFT, 42, note.empty() ? 12 : 4);
  text(back, note, &lv_font_montserrat_12, problem.empty() ? INK_2 : ALERT, LV_ALIGN_TOP_LEFT, 42, 27);

  bool reading = this->picked_ >= 0;
  lv_obj_t *value = text(parent, degrees(reading ? series->at(this->picked_) : lost || room.reporting ? room.now : NAN), &lv_font_montserrat_32,
                         reading || current ? INK : GREY, LV_ALIGN_TOP_RIGHT, -8, 6);
  if (reading) {
    int64_t at = history.start + (int64_t) INFO[this->range_].seconds * this->picked_ / POINTS;
    lv_obj_t *when = text(parent, this->time_(at, INFO[this->range_].read_format), &lv_font_montserrat_12, INK_2, LV_ALIGN_TOP_LEFT, 0, 0);
    lv_obj_align_to(when, value, LV_ALIGN_OUT_LEFT_BOTTOM, -6, -5);
  }

  std::string change = lost ? "" : change_text(this->change_(room));
  const std::pair<const char *, std::string> figures[] = {{"Past hour", change.empty() ? "--" : change},
                                                          {"Low", degrees(series ? series->low : NAN)},
                                                          {"Mean", degrees(series ? series->mean : NAN)},
                                                          {"High", degrees(series ? series->high : NAN)}};
  for (int i = 0; i < 4; i++) {
    text(parent, figures[i].first, &lv_font_montserrat_12, INK_2, LV_ALIGN_TOP_LEFT, 8 + i * 77, 50);
    text(parent, figures[i].second, &lv_font_montserrat_14, INK, LV_ALIGN_TOP_LEFT, 8 + i * 77, 64);
  }

  this->draw_chart_(parent, room);

  for (int i = 0; i < RANGES; i++) {
    bool chosen = i == this->range_;
    lv_obj_t *choice = button(parent, 8 + i * 103, 194, 98, 40, chosen ? INK : BUTTON, [](lv_event_t *event) {
      if (again()) return;
      instance->range_ = (Range) clicked(event);
      instance->picked_ = -1;
      instance->dirty_ = true;
    }, i);
    text(choice, INFO[i].name, &lv_font_montserrat_14, chosen ? 0x000000 : INK, LV_ALIGN_CENTER, 0, 0);
  }
}

void Dashboard::draw_chart_(lv_obj_t *parent, const Room &room) {
  static const int LEFT = 38, TOP = 88, CHART_WIDTH = 274, CHART_HEIGHT = 82;
  auto &info = INFO[this->range_];
  auto &history = this->history_[this->range_];
  auto *series = history.find(room.name);

  if (series == nullptr || std::isnan(series->low)) {
    std::string words = history.status == History::WAITING   ? "Loading..."
                        : history.status == History::MISSING ? "The server has no history for this yet"
                        : history.status == History::FAILED  ? "Couldn't load the history. Trying again shortly"
                                                             : "Nothing recorded yet";
    text(parent, words, &lv_font_montserrat_12, INK_2, LV_ALIGN_TOP_MID, 0, TOP + 32);
    return;
  }

  // the line itself, which is smoother than the highest and lowest readings
  float low = 1000, high = -1000;
  for (int i = 0; i < POINTS; i++) {
    float value = series->at(i);
    if (std::isnan(value)) continue;
    low = std::min(low, value);
    high = std::max(high, value);
  }
  float step = 50;
  for (float candidate : {0.5f, 1.0f, 2.0f, 5.0f, 10.0f, 20.0f})
    if (ceilf(high / candidate) - floorf(low / candidate) <= 4) {
      step = candidate;
      break;
    }
  low = floorf(low / step) * step;
  high = ceilf(high / step) * step;
  if (high == low) high += step;

  int lines = (int) lroundf((high - low) / step);
  for (int i = 0; i <= lines; i++) {
    int y = TOP + CHART_HEIGHT - 1 - i * (CHART_HEIGHT - 1) / lines;
    box(parent, LEFT, y, CHART_WIDTH, 1, LINE, true);
    text(parent, str_sprintf(step < 1 ? "%.1f\u00B0" : "%.0f\u00B0", low + i * step), &lv_font_montserrat_12, INK_2, LV_ALIGN_TOP_LEFT, 4, y - 7);
  }

  // on the hour or the day where we are, which might not be in UTC
  int64_t offset = 0;
  ESPTime local = ESPTime::from_epoch_local(history.start), utc = ESPTime::from_epoch_utc(history.start);
  offset = (local.hour - utc.hour) * 3600 + (local.minute - utc.minute) * 60;
  if (local.day_of_week != utc.day_of_week) offset += (local.day_of_week - utc.day_of_week + 7) % 7 == 1 ? 86400 : -86400;
  for (int64_t at = ((history.start + offset) / info.tick + 1) * info.tick - offset; at < history.start + info.seconds; at += info.tick) {
    int x = LEFT + (int) ((at - history.start) * CHART_WIDTH / info.seconds);
    if (x < LEFT + 12 || x > WIDTH - 20) continue;
    lv_obj_t *label = text(parent, this->time_(at, info.tick_format), &lv_font_montserrat_12, INK_2, LV_ALIGN_TOP_LEFT, 0, 0);
    lv_obj_update_layout(label);
    lv_obj_set_pos(label, std::min<int>(x - lv_obj_get_width(label) / 2, WIDTH - 4 - lv_obj_get_width(label)), TOP + CHART_HEIGHT + 4);
  }

  line_(box(parent, LEFT, TOP, CHART_WIDTH, CHART_HEIGHT), draw_line_, new Line{*series, lv_color_hex(room.colour), low, high, 1, this->picked_});

  // a bigger target than the chart itself
  lv_obj_t *target = box(parent, 0, TOP - 4, WIDTH, CHART_HEIGHT + 22);
  lv_obj_set_clickable(target, true);
  lv_obj_add_event_cb(target, [](lv_event_t *event) {
    if (again()) return;
    lv_point_t point;
    lv_indev_get_point(lv_indev_active(), &point);
    int picked = (point.x - LEFT) * (POINTS - 1) / (CHART_WIDTH - 1);
    picked = std::max(0, std::min(POINTS - 1, picked));
    // tapping the same place puts it away
    instance->picked_ = instance->picked_ >= 0 && std::abs(picked - instance->picked_) < 6 ? -1 : picked;
    instance->dirty_ = true;
  }, LV_EVENT_CLICKED, nullptr);
}

static lv_obj_t *back_to(lv_obj_t *parent, int width, lv_event_cb_t clicked) {
  lv_obj_t *back = button(parent, 4, 2, width, 46, 0x000000, clicked, 0);
  arrow(back, 5, 14);
  return back;
}

void Dashboard::draw_settings_(lv_obj_t *parent) {
  auto words = [parent](const std::string &words, const lv_font_t *font, uint32_t colour, int y) {
    lv_obj_t *label = text(parent, words, font, colour, LV_ALIGN_TOP_MID, 0, y);
    lv_obj_set_width(label, WIDTH - 20);
    lv_obj_set_style_text_align(label, LV_TEXT_ALIGN_CENTER, LV_PART_MAIN);
  };
  // the one that's most likely to be wanted is first, and brighter
  auto choice = [parent](bool first, const char *words, lv_event_cb_t clicked) {
    text(button(parent, 60, first ? 138 : 188, 200, 44, first ? INK : BUTTON, clicked, 0), words, &lv_font_montserrat_14, first ? 0x000000 : INK,
         LV_ALIGN_CENTER, 0, 0);
  };
  auto type_instead = [](lv_event_t *event) {
    if (again()) return;
    std::string server = instance->server_();
    instance->typed_ = is_address(server) ? server : "";
    instance->show_(Screen::TYPING);
  };

  if (this->screen_ == Screen::SETTINGS) {
    lv_obj_t *back = back_to(parent, 190, [](lv_event_t *event) {
      if (!again()) instance->show_(Screen::NONE);
    });
    text(back, "Settings", &lv_font_montserrat_18, INK, LV_ALIGN_TOP_LEFT, 24, 12);

    std::string wifi = network::is_connected() ? "Connected" : "Not connected";
#ifdef USE_WIFI
    if (network::is_connected()) {
      int signal = wifi::global_wifi_component->wifi_rssi();
      wifi += signal >= -67 ? ", good signal" : signal >= -75 ? ", fair signal" : ", weak signal";
    }
#endif
    const std::pair<const char *, std::string> rows[] = {
        {"Server address", this->server_()}, {"Set up the touchscreen", "Tap three crosses"}, {"Wi-Fi", wifi}};
    for (int i = 0; i < 3; i++) {
      lv_obj_t *row = button(parent, 6, 50 + i * 61, WIDTH - 12, 56, TILE, [](lv_event_t *event) {
        if (again()) return;
        if (clicked(event) == 0) {
          instance->show_(Screen::FINDING);
        } else {
          instance->start_calibrating_();
          instance->dirty_ = true;
        }
      }, i);
      text(row, rows[i].first, &lv_font_montserrat_14, INK, LV_ALIGN_TOP_LEFT, 12, 10);
      bool wrong = (i == 0 && this->failures_ >= 2) || (i == 2 && !network::is_connected());
      text(row, rows[i].second, &lv_font_montserrat_12, wrong ? ALERT : INK_2, LV_ALIGN_TOP_LEFT, 12, 30);
      if (i < 2) arrow(row, 284, 19, true);
      else lv_obj_set_clickable(row, false);
    }
    return;
  }

  if (this->screen_ == Screen::CHECKING) {
    words("Checking...", &lv_font_montserrat_18, INK, 94);
    words(this->trying_, &lv_font_montserrat_14, INK_2, 122);
    return;
  }
  if (this->screen_ == Screen::CONNECTED) {
    words(LV_SYMBOL_OK, &lv_font_montserrat_32, INK, 62);
    words("Connected", &lv_font_montserrat_18, INK, 104);
    words(this->server_(), &lv_font_montserrat_14, INK_2, 132);
    return;
  }

  lv_obj_t *back = back_to(parent, 210, [](lv_event_t *event) {
    if (!again()) instance->show_(Screen::SETTINGS);
  });
  text(back, "Server address", &lv_font_montserrat_18, INK, LV_ALIGN_TOP_LEFT, 24, 12);

  if (this->screen_ == Screen::FINDING) {
    words("Looking for the server...", &lv_font_montserrat_18, INK, 94);
    words("It can take a few seconds", &lv_font_montserrat_12, INK_2, 122);
    choice(false, "Type it instead", type_instead);
  } else if (this->screen_ == Screen::FOUND) {
    words("Found the server at", &lv_font_montserrat_14, INK_2, 66);
    words(this->trying_, &lv_font_montserrat_24, INK, 90);
    choice(true, "Use this", [](lv_event_t *event) {
      if (!again()) instance->check_(instance->trying_);
    });
    choice(false, "Type it instead", type_instead);
  } else if (this->screen_ == Screen::NOT_FOUND) {
    words("Couldn't find the server", &lv_font_montserrat_18, INK, 68);
    words("Is it on, and on the same network?", &lv_font_montserrat_12, INK_2, 98);
    choice(true, "Try again", [](lv_event_t *event) {
      if (!again()) instance->show_(Screen::FINDING);
    });
    choice(false, "Type it instead", type_instead);
  } else {
    words(network::is_connected() ? "No temperature-machine at" : "No Wi-Fi, so can't check", &lv_font_montserrat_14, INK_2, 66);
    words(this->trying_, &lv_font_montserrat_24, ALERT, 90);
    choice(true, "Change it", [](lv_event_t *event) {
      if (again()) return;
      instance->typed_ = instance->trying_;
      instance->show_(Screen::TYPING);
    });
    choice(false, "Save it anyway", [](lv_event_t *event) {
      if (again()) return;
      instance->use_(instance->trying_, false);
      instance->show_(Screen::NONE);
    });
  }
}

static const char FIND_KEY = 'f', DELETE_KEY = 'd', SAVE_KEY = 's';

void Dashboard::draw_typing_(lv_obj_t *parent) {
  static const int X[] = {6, 84, 163, 241}, Y[] = {53, 99, 146, 192}, KEY_WIDTH = 73, KEY_HEIGHT = 42, TALL = 88;
  back_to(parent, 42, [](lv_event_t *event) {
    if (!again()) instance->show_(Screen::SETTINGS);
  });
  lv_obj_t *field = box(parent, 50, 6, WIDTH - 56, 40, TILE, true);
  lv_obj_set_style_radius(field, 8, LV_PART_MAIN);
  this->typed_label_ = text(field, "", &lv_font_montserrat_24, INK, LV_ALIGN_LEFT_MID, 12, 0);
  this->typed_cursor_ = box(field, 0, 0, 2, 24, INK, true);

  auto pressed = [](lv_event_t *event) { instance->type_((char) clicked(event)); };
  const char keys[] = {'1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', DELETE_KEY};
  for (int i = 0; i < 12; i++) {
    lv_obj_t *obj = button(parent, X[i % 3], Y[i / 3], KEY_WIDTH, KEY_HEIGHT, BUTTON, pressed, keys[i]);
    bool remove = keys[i] == DELETE_KEY;
    text(obj, remove ? LV_SYMBOL_BACKSPACE : std::string(1, keys[i]), remove ? &lv_font_montserrat_18 : &lv_font_montserrat_24, INK, LV_ALIGN_CENTER, 0, 0);
  }
  text(button(parent, X[3], Y[0], KEY_WIDTH, TALL, BUTTON, pressed, FIND_KEY), "Find it", &lv_font_montserrat_14, INK, LV_ALIGN_CENTER, 0, 0);
  this->save_ = button(parent, X[3], Y[2], KEY_WIDTH, TALL, TILE, pressed, SAVE_KEY);
  text(this->save_, "Save", &lv_font_montserrat_14, GREY, LV_ALIGN_CENTER, 0, 0);
  this->show_typed_();
}

void Dashboard::type_(char key) {
  // quicker than again(), as people type quickly, but a finger that flickers still shouldn't type twice
  static uint32_t last = 0;
  if (holding || millis() - last < 200) return;
  last = millis();

  if (key == FIND_KEY) {
    this->show_(Screen::FINDING);
  } else if (key == SAVE_KEY) {
    if (is_address(this->typed_)) this->check_(this->typed_);
  } else {
    if (key != DELETE_KEY && this->typed_.size() < 15) this->typed_ += key;
    if (key == DELETE_KEY && !this->typed_.empty()) this->typed_.pop_back();
    this->show_typed_();
  }
}

/** Changes only what it needs to, as drawing everything for each key would be slow. */
void Dashboard::show_typed_() {
  if (this->typed_label_ == nullptr) return;
  lv_label_set_text(this->typed_label_, this->typed_.c_str());
  lv_obj_update_layout(this->typed_label_);
  lv_obj_align_to(this->typed_cursor_, this->typed_label_, LV_ALIGN_OUT_RIGHT_MID, 2, 0);
  bool ready = is_address(this->typed_);
  lv_obj_set_clickable(this->save_, ready);
  lv_obj_set_style_bg_color(this->save_, lv_color_hex(ready ? INK : TILE), LV_PART_MAIN);
  lv_obj_set_style_text_color(lv_obj_get_child(this->save_, 0), lv_color_hex(ready ? 0x000000 : GREY), LV_PART_MAIN);
}

void Dashboard::draw_calibration_(lv_obj_t *parent) {
  const int *cross = CROSSES[this->calibrating_];
  box(parent, cross[0] - 12, cross[1] - 1, 25, 3, INK, true);
  box(parent, cross[0] - 1, cross[1] - 12, 3, 25, INK, true);
  text(parent, "Tap the cross", &lv_font_montserrat_24, INK, LV_ALIGN_CENTER, 0, -10);
  text(parent, this->calibration_failed_ ? "That didn't work, so let's start again" : str_sprintf("%d of 3, to set up the touchscreen", this->calibrating_ + 1),
       &lv_font_montserrat_14, this->calibration_failed_ ? ALERT : INK_2, LV_ALIGN_CENTER, 0, 18);
}

// ---- touch

void Dashboard::touch_() {
  auto touch = this->touchscreen_->get_touch();
  uint32_t now = millis();
  bool was_touched = this->touched_;
  this->down_ = touch.has_value();
  if (this->down_) {
    this->last_down_ = now;
    if (!was_touched) {
      this->touched_at_ = now;
      this->raw_x_.clear();
      this->raw_y_.clear();
    }
    if (this->raw_x_.size() < 64 && (this->raw_x_.empty() || touch->x_raw != this->raw_x_.back() || touch->y_raw != this->raw_y_.back())) {
      this->raw_x_.push_back(touch->x_raw);
      this->raw_y_.push_back(touch->y_raw);
    }
  }
  // it can lose a finger for a moment, which isn't the same as letting go
  this->touched_ = this->down_ || (was_touched && now - this->last_down_ < LET_GO_AFTER);

  if (this->touched_) {
    // holding is the way back if it was set up badly, so it can't depend on where it's touched
    if (this->calibrating_ < 0 && (!this->calibrated_ || now - this->touched_at_ > HOLD_TO_CALIBRATE)) {
      this->start_calibrating_();
      this->draw_();
    } else if (this->calibrating_ < 0 && this->screen_ == Screen::NONE && this->open_.empty()) {
      if (now - this->touched_at_ > HOLD_FOR_SETTINGS) {
        holding = true;
        this->when_let_go_ = nullptr;
        this->show_(Screen::SETTINGS);
        this->dirty_ = false;
        this->draw_();
      } else if (!this->hinted_ && now - this->touched_at_ > HINT_AFTER) {
        holding = this->hinted_ = true;
        lv_obj_t *hint = box(lv_screen_active(), 40, 92, 240, 56, INK, true);
        lv_obj_set_style_radius(hint, 10, LV_PART_MAIN);
        text(hint, "Keep holding for settings", &lv_font_montserrat_14, 0x000000, LV_ALIGN_CENTER, 0, 0);
      }
    }
    return;
  }
  holding = false;
  if (this->hinted_) {
    // it was held, but not for long enough
    this->hinted_ = false;
    this->when_let_go_ = nullptr;
    this->dirty_ = true;
  }
  if (this->when_let_go_) {
    // a finger that flickers looks like a tap, so this waits until it has really gone
    this->when_let_go_();
    this->when_let_go_ = nullptr;
  }
  if (was_touched && this->ignore_release_) {
    this->ignore_release_ = false;
    // so that what's reported from here on hasn't been turned around
    this->touchscreen_->set_swap_xy(false);
    return;
  }
  if (this->calibrating_ < 0) return;
  if (was_touched) {
    this->calibrating_since_ = now;
    this->calibrate_();
  } else if (now - this->calibrating_since_ > CALIBRATION_TIMEOUT) {
    // nobody's there, so show the temperatures. If it's still not set up, touching it will bring this back
    this->calibrating_ = -1;
    Calibration calibration;
    if (this->saved_.load(&calibration)) this->apply_(calibration);
    this->dirty_ = true;
  }
}

void Dashboard::start_calibrating_() {
  ESP_LOGI(TAG, "Setting up the touchscreen");
  this->calibrating_ = 0;
  this->calibrating_since_ = millis();
  this->calibration_failed_ = false;
  this->when_let_go_ = nullptr;
  this->open_.clear();
  this->screen_ = Screen::NONE;
  // the touch that asked for this isn't on a cross, and until it's over what's reported can't change
  this->ignore_release_ = this->touched_;
  if (!this->touched_) this->touchscreen_->set_swap_xy(false);
}

/** The middle one, as readings are at their worst when a finger arrives and leaves. */
static int16_t middle(std::vector<int16_t> values) {
  std::sort(values.begin(), values.end());
  return values.empty() ? 0 : values[values.size() / 2];
}

void Dashboard::calibrate_() {
  int16_t x = middle(this->raw_x_), y = middle(this->raw_y_);
  ESP_LOGI(TAG, "Cross %d was touched at %d, %d, from %u readings", this->calibrating_ + 1, x, y, (unsigned) this->raw_x_.size());
  this->raw_[this->calibrating_][0] = x;
  this->raw_[this->calibrating_][1] = y;
  this->dirty_ = true;
  this->calibration_failed_ = false;
  if (++this->calibrating_ < 3) return;

  // the first two are side by side, and the first and last are one above the other
  auto moved = [this](int to, int axis) { return this->raw_[to][axis] - this->raw_[0][axis]; };
  int across = std::abs(moved(1, 1)) > std::abs(moved(1, 0)) ? 1 : 0, down = 1 - across;
  if (std::abs(moved(1, across)) < 800 || std::abs(moved(2, down)) < 800 || std::abs(moved(1, down)) > 500 || std::abs(moved(2, across)) > 500) {
    ESP_LOGW(TAG, "Those don't look like the crosses");
    this->calibration_failed_ = true;
    this->calibrating_ = 0;
    return;
  }

  Calibration calibration{};
  calibration.swap = across == 1;
  auto ends = [this](int axis, int to, int from_pixel, int to_pixel, int size, int16_t &min, int16_t &max, bool &mirror) {
    float each = (float) (this->raw_[to][axis] - this->raw_[0][axis]) / (to_pixel - from_pixel);
    float start = this->raw_[0][axis] - each * from_pixel, end = start + each * size;
    mirror = start > end;
    min = (int16_t) lroundf(std::min(start, end));
    max = (int16_t) lroundf(std::max(start, end));
  };
  ends(across, 1, CROSSES[0][0], CROSSES[1][0], WIDTH, calibration.x_min, calibration.x_max, calibration.mirror_x);
  ends(down, 2, CROSSES[0][1], CROSSES[2][1], HEIGHT, calibration.y_min, calibration.y_max, calibration.mirror_y);
  this->apply_(calibration);
  this->saved_.save(&calibration);
  this->calibrated_ = true;
  global_preferences->sync();
  this->calibrating_ = -1;
}

void Dashboard::apply_(const Calibration &c) {
  ESP_LOGI(TAG, "Touch: x %d to %d%s, y %d to %d%s%s", c.x_min, c.x_max, c.mirror_x ? " mirrored" : "", c.y_min, c.y_max,
           c.mirror_y ? " mirrored" : "", c.swap ? ", swapped" : "");
  this->touchscreen_->set_swap_xy(c.swap);
  this->touchscreen_->set_mirror_x(c.mirror_x);
  this->touchscreen_->set_mirror_y(c.mirror_y);
  this->touchscreen_->set_calibration(c.x_min, c.x_max, c.y_min, c.y_max);
}

}  // namespace esphome::dashboard
