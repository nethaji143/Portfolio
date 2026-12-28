import 'package:material_ui/material_ui.dart';

Widget formField(TextEditingController c, String label, {bool numeric = false, bool secret = false, bool requiredField = false}) => Padding(
  padding: const EdgeInsets.symmetric(vertical: 6),
  child: TextField(
    controller: c,
    obscureText: secret,
    keyboardType: numeric ? const TextInputType.numberWithOptions(decimal: true) : null,
    decoration: InputDecoration(
      label: Text.rich(TextSpan(children: [
        TextSpan(text: label),
        if (requiredField) const TextSpan(text: ' *', style: TextStyle(color: Colors.red)),
      ])),
      border: const OutlineInputBorder(),
    ),
  ),
);
