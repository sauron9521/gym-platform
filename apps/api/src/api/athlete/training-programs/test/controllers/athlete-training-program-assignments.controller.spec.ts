import {
  TrainingProgramsService,
  type TrainingProgramActor,
} from '#src/modules/training-programs/public-api';
import { AthleteTrainingProgramAssignmentsController } from '../../controllers/athlete-training-program-assignments.controller.js';

describe('AthleteTrainingProgramAssignmentsController', () => {
  const service = {
    completeAssignment: vi.fn(),
  };

  let controller: AthleteTrainingProgramAssignmentsController;

  const actor: TrainingProgramActor = {
    id: 'athlete-1',
    role: 'ATHLETE',
  };

  beforeEach(() => {
    vi.resetAllMocks();
    controller = new AthleteTrainingProgramAssignmentsController(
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
});
