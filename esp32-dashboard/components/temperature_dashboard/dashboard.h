#pragma once

#include "esphome/components/http_request/http_request.h"
#include "esphome/components/lvgl/lvgl_proxy.h"
#include "esphome/components/socket/socket.h"
#include "esphome/components/time/real_time_clock.h"
#include "esphome/components/touchscreen/touchscreen.h"
#include "esphome/core/component.h"
#include "esphome/core/helpers.h"
#include "esphome/core/preferences.h"

#include "history.h"

#include <functional>
#include <map>
#include <memory>
#include <string>
#include <vector>

namespace esphome::dashboard {

using ::temperature_history::GAP;
using ::temperature_history::HistoryReader;
using ::temperature_history::POINTS;
using ::temperature_history::Series;

enum Range : uint8_t { DAY, WEEK, MONTH, RANGES };

/** What the server last said about a room. */
struct Room {
  std::string name;
  uint32_t colour{0};
  float now{NAN};
  uint8_t sensors{0}, working{0};
  bool reporting{false};
  int64_t seconds{0};       // when the server says it was read
  uint32_t changed_at{0};   // when we last saw that change
};

struct History {
  enum { WAITING, LOADED, MISSING, FAILED } status{WAITING};
  std::vector<Series> rooms;
  int64_t start{0};
  uint32_t tried_at{0};
  bool tried{false};

  const Series *find(const std::string &room) const;
};

/** How to turn what the touchscreen reports into pixels. Kept in flash. */
struct Calibration {
  int16_t x_min, x_max, y_min, y_max;
  bool swap, mirror_x, mirror_y;
};

/** An address that was chosen on the display, in place of the one it was installed with. Kept in flash. */
struct SavedServer {
  char address[16];
};

/** What's showing in place of the temperatures, if anything. */
enum class Screen : uint8_t { NONE, SETTINGS, FINDING, FOUND, NOT_FOUND, TYPING, CHECKING, CONNECTED, NOT_THERE };

class Dashboard : public Component {
 public:
  void set_http(http_request::HttpRequestComponent *http) { this->http_ = http; }
  void set_touchscreen(touchscreen::Touchscreen *touchscreen) { this->touchscreen_ = touchscreen; }
  void set_clock(time::RealTimeClock *clock) { this->clock_ = clock; }
  void set_url(const std::string &url) { this->url_ = url; }
  /** Rooms take their colours in the order they're given here, then in the order they're first seen. */
  void give_colour(const std::string &room) { this->colour_order_.push_back(room); }

  void setup() override;
  void loop() override;
  void dump_config() override;
  float get_setup_priority() const override { return setup_priority::LATE; }

 protected:
  // fetching, one thing at a time
  enum Fetch : int8_t { NOTHING = -1, HISTORY = 0, LIVE = RANGES, TRIAL };
  void fetch_();
  void begin_(int8_t what);
  void finish_(bool ok);
  void abandon_();
  bool due_(Range range) const;
  bool live_(const std::string &body);
  void lost_();

  // rooms
  Room *room_(const std::string &name);
  uint32_t colour_(const std::string &name);
  std::string problem_(const Room &room, bool brief) const;
  float change_(const Room &room) const;
  bool stale_(const Room &room) const;
  std::string time_(int64_t seconds, const char *format) const;

  // settings
  void show_(Screen screen);
  void find_();
  void check_(const std::string &address);
  void use_(const std::string &address, bool answered);
  std::string server_() const;
  void type_(char key);
  void show_typed_();
  void draw_settings_(lv_obj_t *parent);
  void draw_typing_(lv_obj_t *parent);

  // drawing
  void draw_();
  void draw_rooms_(lv_obj_t *parent);
  void draw_room_(lv_obj_t *parent, Room &room);
  void draw_calibration_(lv_obj_t *parent);
  void draw_chart_(lv_obj_t *parent, const Room &room);
  static void draw_line_(lv_event_t *event);

  // touch
  void touch_();
  void start_calibrating_();
  void calibrate_();
  void apply_(const Calibration &calibration);

  http_request::HttpRequestComponent *http_{nullptr};
  touchscreen::Touchscreen *touchscreen_{nullptr};
  time::RealTimeClock *clock_{nullptr};
  std::string url_;

  int8_t fetching_{NOTHING};
  std::shared_ptr<http_request::HttpContainer> response_;
  bool reading_{false};
  uint32_t fetch_started_{0}, last_data_{0}, last_live_{0};
  std::string body_;
  std::unique_ptr<HistoryReader> reader_;
  std::vector<Series> received_;

  std::vector<Room> rooms_;
  std::vector<std::string> colour_order_;
  History history_[RANGES];
  uint8_t failures_{0};
  bool heard_{false};
  bool online_{false};  // whether the Wi-Fi was working last time we looked
  int64_t last_heard_{0};

  bool dirty_{true};
  std::string open_;  // the room being shown, if any
  Range range_{DAY};
  int picked_{-1};    // the point on the chart being read, if any
  size_t page_{0};
  bool was_stale_{false};

  Screen screen_{Screen::NONE};
  uint32_t screen_since_{0};
  std::string trying_, typed_;  // server addresses
  std::unique_ptr<socket::Socket> finder_;
  uint32_t asked_at_{0};
  ESPPreferenceObject saved_server_;
  // parts of the screen that change as an address is typed
  lv_obj_t *typed_label_{nullptr}, *typed_cursor_{nullptr}, *save_{nullptr};
  std::function<void()> when_let_go_;  // what a tap does, if it turns out not to be a hold
  bool hinted_{false};  // that holding for longer opens the settings

  ESPPreferenceObject saved_;
  int8_t calibrating_{-1};  // which cross is being shown, if any
  uint32_t calibrating_since_{0};
  bool calibration_failed_{false};
  bool calibrated_{false};
  bool down_{false};     // what the touchscreen says, which can flicker
  bool touched_{false};  // the same, but steadier
  uint32_t touched_at_{0}, last_down_{0};
  bool ignore_release_{false};
  std::vector<int16_t> raw_x_, raw_y_;  // everywhere it was during this touch
  int16_t raw_[3][2]{};
};

}  // namespace esphome::dashboard
