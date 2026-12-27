Pod::Spec.new do |s|
  s.name           = 'RoomScan'
  s.version        = '1.0.0'
  s.summary        = 'LiDAR room scanning with Apple RoomPlan'
  s.description    = 'Presents Apple RoomPlan and returns the walls, openings and objects it finds.'
  s.license        = 'Proprietary'
  s.author         = 'TESANORI Studios'
  s.homepage       = 'https://www.tesanori.com'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'RoomPlan', 'RealityKit', 'ARKit', 'AVFoundation'

  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
