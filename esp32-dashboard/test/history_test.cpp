// Run with: c++ -std=c++17 -fsanitize=address,undefined -o /tmp/history_test test/history_test.cpp && /tmp/history_test
// Give it a file and its number of days, to see what would be drawn from it.

#include "../components/temperature_dashboard/history.h"
#include <cstdio>
#include <fstream>
#include <sstream>

using namespace temperature_history;

static int failures = 0;
static void check(bool ok, const char *what) {
  printf("%s %s\n", ok ? "ok  " : "FAIL", what);
  if (!ok) failures++;
}
static bool near(float a, float b) { return std::fabs(a - b) < 0.011f; }

struct Result {
  bool ok;
  int64_t start;
  std::vector<Series> rooms;
};

static Result parse(const std::string &text, uint32_t seconds, size_t chunk) {
  Result result;
  HistoryReader reader(seconds, [&](const Series &series) { result.rooms.push_back(series); });
  for (size_t i = 0; i < text.size(); i += chunk) reader.read(text.data() + i, std::min(chunk, text.size() - i));
  result.ok = reader.finish();
  result.start = reader.start();
  return result;
}

static std::string sensor(const std::string &label, std::vector<std::string> values, int64_t start = 1000, int step = 600) {
  std::string text = "{ \"label\" : \"" + label + "\", \"data\" : [";
  for (size_t i = 0; i < values.size(); i++)
    text += std::string(i ? "," : "") + "\n { \"x\" : " + std::to_string((start + (int64_t) i * step) * 1000) + ", \"y\" : \"" + values[i] + "\" }";
  return text + "] }";
}

int main(int argc, char **argv) {
  if (argc == 3) {
    std::ifstream file(argv[1]);
    std::stringstream text;
    text << file.rdbuf();
    auto result = parse(text.str(), atoi(argv[2]) * 86400, 1000);
    printf("%s, from %lld\n", result.ok ? "ok" : "FAILED", (long long) result.start);
    for (auto &s : result.rooms) {
      int gaps = 0;
      for (auto p : s.points) gaps += p == GAP;
      printf("%s: %.2f to %.2f, mean %.2f, last seen %lld, %d gaps\n", s.room.c_str(), s.low, s.high, s.mean, (long long) s.last_seen, gaps);
    }
    return result.ok ? 0 : 1;
  }

  auto one = "[" + sensor("study-sensor-1", {"+1.9500000000E01", "NaN", "-5.0E-01"}) + "]";
  for (size_t chunk : {1, 7, 4096}) {
    auto r = parse(one, 86400, chunk);
    check(r.ok && r.rooms.size() == 1 && r.rooms[0].room == "study", "reads a room, however it's split up");
    check(near(r.rooms[0].at(0), 19.5) && std::isnan(r.rooms[0].at(1)), "keeps gaps");
    check(near(r.rooms[0].low, -0.5) && near(r.rooms[0].high, 19.5) && near(r.rooms[0].mean, 9.5), "low, high and mean");
    check(r.start == 1000 && r.rooms[0].last_seen == 2200, "when it starts and was last seen");
  }
  auto two = parse("[" + sensor("a-sensor-1", {"10", "20"}) + "," + sensor("a-sensor-2", {"20", "NaN"}) + "," + sensor("b-sensor-1", {"1"}) + "]", 86400, 64);
  check(two.ok && two.rooms.size() == 2, "joins a room's sensors");
  check(near(two.rooms[0].at(0), 15) && near(two.rooms[0].high, 20) && near(two.rooms[0].low, 15), "averages them, leaving out any that failed");
  check(near(two.rooms[1].at(0), 1) && near(two.rooms[1].high, 1), "starts afresh for the next room");
  auto none = parse("[" + sensor("a-sensor-1", {"NaN", "NaN"}) + "]", 86400, 64);
  check(none.ok && std::isnan(none.rooms[0].mean) && none.rooms[0].last_seen == 0, "a room with nothing recorded");
  check(parse("[]", 86400, 64).ok, "no rooms");
  check(!parse("", 86400, 64).ok, "rejects an empty reply");
  check(!parse(one.substr(0, one.size() - 20), 86400, 64).ok, "rejects one cut short");
  check(!parse("Not found", 86400, 64).ok && !parse("<html>[]</html>", 86400, 64).ok, "rejects something else");
  auto dashes = parse("[" + sensor("back-sensor-room-sensor-1", {"1"}) + "]", 86400, 64);
  check(dashes.rooms[0].room == "back-sensor-room", "a room with an awkward name");
  printf("%d failed\n", failures);
  return failures ? 1 : 0;
}
