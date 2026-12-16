# RoboSim

A virtual robotics lab for students. Design a chassis, wire a circuit, program a controller and see the same robot drive through a simulated warehouse.

**Project status** — Planning and model specifications. The first release milestone is a library of 5,000+ verified real components. The student application, including AI chat, follows the library review.

## What a student can ask RoboSim AI to do

> Build a two-wheel rover with an Uno, add a distance sensor, and write Python to stop 20 cm from an obstacle. Explain why I need a motor driver.

The assistant will propose real catalog parts, show the wiring and code changes, and flag missing connections. The student can inspect the 3D preview, apply the build as one undoable edit, and choose when to run it.

Students can use their own provider API key without a RoboSim subscription. The provider may bill for usage. A future paid option will supply AI through RoboSim. The lab, editor and simulator will work without an AI key.

## Development order

1. Establish shared modeling conventions, provenance and validation.
2. Produce and review the complete component library in parallel on isolated Git branches.
3. Review the interactive Figma Make design, then implement the engineering workspace, programming tools, simulation and assistant.
4. Release project sharing, learning challenges and performance analytics after integration testing.

The source repository holds design documents, code and redistributable assets. Never commit API keys, student projects or private conversations.
