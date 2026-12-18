<?php
// Isolated API contract test: no WordPress install and no real payment request.
define('ABSPATH', __DIR__);
define('KOBARA_API_LIVE_BASE_URL', 'https://api.example/v1');
define('KOBARA_API_TEST_BASE_URL', 'https://sandbox.example/v1');
define('KOBARA_PLUGIN_VERSION', '2.0.1');
function __($text, $domain = '') { return $text; }
function wp_json_encode($value) { return json_encode($value); }
function wp_remote_post($url, $options) { return $GLOBALS['fixture']; }
function is_wp_error($value) { return $value === 'network-error'; }
function wp_remote_retrieve_response_code($value) { return $value['status']; }
function wp_remote_retrieve_body($value) { return $value['body']; }
function wp_parse_url($value) { return parse_url($value); }
function esc_url_raw($value) { return $value; }
function sanitize_text_field($value) { return strip_tags($value); }
class FixtureLogger {
    public function warning($message, $context) {
        $GLOBALS['safe_logs'][] = json_encode(array($message, $context));
    }
}
function wc_get_logger() { return new FixtureLogger(); }
require __DIR__ . '/../wordpress-plugin/kobara-wordpress-plugin/includes/class-kobara-api-client.php';
$client = new Kobara_API_Client('fixture-only-not-a-credential', true);
foreach (array('network-error', array('status'=>500,'body'=>'<html>private backend</html>'),
    array('status'=>502,'body'=>json_encode(array('message'=>'secret backend error','error'=>'nginx stack')))) as $fixture) {
    $GLOBALS['fixture'] = $fixture;
    $result = $client->create_payment(1,1300,'HTG','natcash',array(),'https://shop.example/success','https://shop.example/cancel');
    if ($result['success'] || preg_match('/secret|nginx|backend|stack/i', $result['message'])) throw new Exception('Unsafe customer message');
}
if (Kobara_API_Client::customer_message('secret upstream message') !== Kobara_API_Client::customer_message('')) throw new Exception('Unsafe unknown error');
if (preg_match('/secret backend|nginx|stack|fixture-only-not-a-credential/', implode('', $GLOBALS['safe_logs']))) throw new Exception('Sensitive plugin log');
echo "PASS plugin customer errors do not expose transport or upstream details\n";
