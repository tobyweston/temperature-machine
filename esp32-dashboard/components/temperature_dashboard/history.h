#pragma once

// Boils down temperature-machine's history files as they arrive. The one for 24 hours is over 200 KB for each sensor,
// far more than the board could hold, so nothing is kept but an average for each point that will be drawn.
//
// There's nothing from ESPHome in here, so it can be tested on its own. See test/history_test.cpp.

#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <limits>
#include <string>
#include <vector>

namespace temperature_history {

static const int POINTS = 144;
static const int16_t GAP = INT16_MIN;
static const float NONE = NAN;

/** One room's temperatures over a range, with a room's sensors averaged. Points are in hundredths of a degree. */
struct Series {
  std::string room;
  int16_t points[POINTS];
  float low{NONE}, mean{NONE}, high{NONE};
  int64_t last_seen{0};  // in seconds, or 0 if there's nothing recorded

  float at(int i) const { return i < 0 || i >= POINTS || points[i] == GAP ? NONE : points[i] / 100.0f; }
};

/** A file looks like [{"label": "study-sensor-1", "data": [{"x": 1798728390000, "y": "+1.9E01"}, ...]}, ...] */
class HistoryReader {
 public:
  /** The files hold slightly different times, so what's drawn is the `seconds` up to the last time in the file. */
  HistoryReader(uint32_t seconds, std::function<void(const Series &)> on_room)
      : seconds_(seconds), on_room_(std::move(on_room)) {}

  void read(const char *data, size_t length) {
    for (size_t i = 0; i < length; i++) this->read_(data[i]);
  }

  /** Call when there's no more to read. False if the file was cut short, or wasn't what we expected. */
  bool finish() {
    if (this->depth_ != 0 || !this->started_ || this->broken_) return false;
    this->end_room_();
    return true;
  }

  /** When the first point is, in seconds. Only known once something has been read. */
  int64_t start() const { return this->start_; }

 private:
  void read_(char c) {
    if (this->in_string_) {
      if (c == '"') {
        this->in_string_ = false;
        this->string_();
      } else {
        this->append_(c);
      }
      return;
    }
    switch (c) {
      case '"':
        this->in_string_ = true;
        this->clear_();
        break;
      case ':':
        // the string before this was a name rather than a value
        this->name_ = strcmp(this->token_, "label") == 0 ? LABEL : this->token_[0] == 'x' ? X : this->token_[0] == 'y' ? Y : OTHER;
        this->clear_();
        break;
      case '[':
      case '{':
        this->started_ = true;
        this->depth_++;
        this->name_ = OTHER;
        this->clear_();
        break;
      case ']':
      case '}':
      case ',':
        if (this->name_ == X && this->length_ > 0) this->time_ = strtoll(this->token_, nullptr, 10) / 1000;
        if (this->name_ == Y && this->length_ > 0) this->value_(this->token_);  // in case it's ever sent as a number
        this->name_ = OTHER;
        this->clear_();
        if (c != ',' && --this->depth_ < 0) this->broken_ = true;
        break;
      default:
        if (c > ' ') {
          if (!this->started_) this->broken_ = true;
          this->append_(c);
        }
    }
  }

  void string_() {
    if (this->name_ == LABEL) this->sensor_(this->token_);
    if (this->name_ == Y) this->value_(this->token_);
    if (this->name_ != OTHER) {
      this->name_ = OTHER;
      this->clear_();
    }
  }

  void sensor_(const std::string &label) {
    std::string room = label.substr(0, label.rfind("-sensor-"));
    if (room != this->room_) {
      this->end_room_();
      this->room_ = room;
      this->sensors_ = 0;
      this->low_ = std::numeric_limits<float>::max();
      this->high_ = std::numeric_limits<float>::lowest();
      this->last_seen_ = 0;
      this->sums_.assign(POINTS, 0);
      this->counts_.assign(POINTS, 0);
    }
    this->sensors_++;
  }

  void value_(const char *text) {
    if (this->room_.empty() || this->time_ == 0) return;
    // times are the same for every sensor, so the first one says where everything goes. As the file is in order, its first
    // time is as far back as it goes
    if (this->start_ == 0) this->start_ = this->time_;
    float value = strtof(text, nullptr);
    if (!std::isfinite(value)) return;
    int64_t point = (this->time_ - this->start_) * POINTS / this->seconds_;
    if (point < 0) return;
    if (point >= POINTS) point = POINTS - 1;
    this->sums_[point] += value;
    this->counts_[point]++;
    if (value < this->low_) this->low_ = value;
    if (value > this->high_) this->high_ = value;
    if (this->time_ > this->last_seen_) this->last_seen_ = this->time_;
  }

  void end_room_() {
    if (this->room_.empty()) return;
    Series series;
    series.room = this->room_;
    series.last_seen = this->last_seen_;
    double sum = 0;
    uint32_t count = 0;
    float low = std::numeric_limits<float>::max(), high = std::numeric_limits<float>::lowest();
    for (int i = 0; i < POINTS; i++) {
      if (this->counts_[i] == 0) {
        series.points[i] = GAP;
        continue;
      }
      float average = this->sums_[i] / this->counts_[i];
      series.points[i] = (int16_t) lroundf(average * 100);
      sum += this->sums_[i];
      count += this->counts_[i];
      if (average < low) low = average;
      if (average > high) high = average;
    }
    if (count > 0) {
      // with several sensors, it's how low their average went that matters rather than any one of them
      series.low = this->sensors_ == 1 ? this->low_ : low;
      series.high = this->sensors_ == 1 ? this->high_ : high;
      series.mean = sum / count;
    }
    this->on_room_(series);
    this->room_.clear();
  }

  void append_(char c) {
    if (this->length_ < sizeof(this->token_) - 1) {
      this->token_[this->length_++] = c;
      this->token_[this->length_] = 0;
    }
  }

  void clear_() {
    this->length_ = 0;
    this->token_[0] = 0;
  }

  enum Name { OTHER, LABEL, X, Y };

  uint32_t seconds_;
  std::function<void(const Series &)> on_room_;
  char token_[64]{};
  size_t length_{0};
  Name name_{OTHER};
  bool in_string_{false}, started_{false}, broken_{false};
  int depth_{0};
  int64_t time_{0}, start_{0}, last_seen_{0};
  std::string room_;
  int sensors_{0};
  float low_{0}, high_{0};
  std::vector<float> sums_;
  std::vector<uint16_t> counts_;
};

}  // namespace temperature_history
