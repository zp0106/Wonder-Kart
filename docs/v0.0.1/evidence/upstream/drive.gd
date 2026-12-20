extends SceneTree

func _initialize() -> void:
	call_deferred("drive")

func drive() -> void:
	var town := (load("res://town/town_scene.tscn") as PackedScene).instantiate()
	var van := (load("res://vehicles/car_base.tscn") as PackedScene).instantiate()
	town.setup(van, func(): pass, false)
	root.add_child(town)
	var car := van.get_child(0) as VehicleBody3D
	print("Class=", car.get_class(), ", physics ticks/s=", Engine.physics_ticks_per_second)
	for i in 90:
		await physics_frame
	var start := car.global_position
	print("Settled at ", start)
	Input.action_press("accelerate")
	for i in 120:
		await physics_frame
	var speed := car.linear_velocity.length()
	var moved := car.global_position.distance_to(start)
	print("Accelerate: position=", car.global_position, ", speed=", speed, ", displacement=", moved)
	Input.action_press("turn_left")
	for i in 30:
		await physics_frame
	var steer := car.steering
	print("Left: steering=", steer, ", speed=", car.linear_velocity.length())
	Input.action_release("accelerate")
	Input.action_release("turn_left")
	Input.action_press("reverse")
	for i in 30:
		await physics_frame
	var brake_speed := car.linear_velocity.length()
	print("Reverse input: steering=", car.steering, ", speed=", brake_speed)
	Input.action_release("reverse")
	car.get_node("EngineSound").stop()
	town.queue_free()
	for i in 10:
		OS.delay_msec(20)
		await process_frame
	quit(0 if speed > 1 and moved > 1 and steer > 0 and brake_speed < speed else 1)
