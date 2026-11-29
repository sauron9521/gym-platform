import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { TrainingProgramAssignmentsController } from '../../controllers/training-program-assignments.controller.js';
import { TrainingProgramsService, type TrainingProgramActor } from '../../public-api.js';

describe('TrainingProgramAssignmentsController', () => {
  const service = {
    completeAssignment: vi.fn(),
    cancelAssignment: vi.fn(),
    assignVersionToAthlete: vi.fn(),
  };

  let controller: TrainingProgramAssignmentsController;

  const actor: TrainingProgramActor = {
    id: 'trainer-1',
    role: 'TRAINER',
  };

  beforeEach(() => {
    vi.resetAllMocks();
    controller = new TrainingProgramAssignmentsController(
      service as unknown as TrainingProgramsService,
    );
  });

  it('should complete an assignment', async () => {
    service.completeAssignment.mockResolvedValue({
      id: 'assignment-1',
      status: 'COMPLETED',
    });

    await controller.completeAssignment('assignment-1', actor);

    expect(service.completeAssignment).toHaveBeenCalledWith('assignment-1', actor);
  });

  it('should cancel an assignment', async () => {
    const body = {
      reason: 'Program changed',
    };

    service.cancelAssignment.mockResolvedValue({
      id: 'assignment-1',
      status: 'CANCELLED',
    });

    await controller.cancelAssignment('assignment-1', actor, body);

    expect(service.cancelAssignment).toHaveBeenCalledWith('assignment-1', actor, body);
  });

  it('should assign a published version to an athlete', async () => {
    const body = {
      trainerAthleteId: 'relationship-1',
    };

    service.assignVersionToAthlete.mockResolvedValue({
      id: 'assignment-1',
      status: 'ACTIVE',
    });

    await controller.assignVersionToAthlete('program-1', 'version-1', actor, body);

    expect(service.assignVersionToAthlete).toHaveBeenCalledWith(
      actor,
      'program-1',
      'version-1',
      body,
    );
  });
  it.each([
    ['completeAssignment', 'assignments/:assignmentId/complete', RequestMethod.POST],
    ['cancelAssignment', 'assignments/:assignmentId/cancel', RequestMethod.POST],
    ['assignVersionToAthlete', ':programId/versions/:versionId/assignments', RequestMethod.POST],
  ] as const)('preserves the HTTP route for %s', (handler, path, method) => {
    const action = TrainingProgramAssignmentsController.prototype[handler];
    expect(Reflect.getMetadata(PATH_METADATA, action)).toBe(path);
    expect(Reflect.getMetadata(METHOD_METADATA, action)).toBe(method);
  });
});
