Pod::Spec.new do |s|
  s.name = 'LogM8Billing'
  s.version = '0.1.0'
  s.summary = 'RevenueCat billing bridge for LogM8'
  s.author = 'LogM8'
  s.homepage = 'https://example.invalid/logm8'
  s.license = { :type => 'UNLICENSED' }
  s.platforms = { :ios => '16.4' }
  s.source = { :git => '' }
  s.static_framework = true
  s.source_files = '**/*.swift'
  s.dependency 'ExpoModulesCore'
  s.dependency 'RevenueCat', '5.105.0'
  s.dependency 'RevenueCatUI', '5.105.0'
end
