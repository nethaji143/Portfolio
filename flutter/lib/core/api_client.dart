import 'dart:convert';
import 'package:http/http.dart' as http;

class Api {
  String base = const String.fromEnvironment('PORTFOLIO_URL', defaultValue: 'https://portfolio.home.arpa');
  String? token;

  Future<dynamic> call(String path, {String method = 'GET', Map<String, dynamic>? body}) async {
    final request = http.Request(method, Uri.parse('${base.replaceFirst(RegExp(r"/+$"), "")}/api$path'));
    if (token != null) request.headers['Authorization'] = 'Bearer $token';
    if (body != null) {
      request.headers['Content-Type'] = 'application/json';
      request.body = jsonEncode(body);
    }
    final res = await http.Response.fromStream(await request.send().timeout(const Duration(seconds: 15)));
    if (res.statusCode < 200 || res.statusCode >= 300) {
      if (res.statusCode == 401) token = null;
      throw Exception('Request failed (${res.statusCode}).');
    }
    return jsonDecode(res.body);
  }
}
