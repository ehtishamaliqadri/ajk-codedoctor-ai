<?php
// Isolated vulnerable fixture for AJK CodeDoctor AI automated security tests only.
$userId = $_GET['id'] ?? '1';
$pdo = new PDO('sqlite::memory:');
$rows = $pdo->query("SELECT * FROM users WHERE id = $userId");

echo $_GET['name'];

$target = $_GET['file'];
readfile($target);

move_uploaded_file($_FILES['doc']['tmp_name'], '/tmp/uploads/' . $_FILES['doc']['name']);

$password = 'test';
$hashed = md5($password);
$api_key = "sk_live_test_fixture_key_00001";
eval('$x = 1;');
