const express = require('express');
const { authenticateToken, requireAxymixStaff } = require('../middleware/auth');
const { taskUpload } = require('../middleware/upload');
const {
  listTasks, createTask, getTask, updateTask, deleteTask,
  updateAssignees,
  addComment, editComment, deleteComment,
  uploadFile, deleteFile, downloadFile,
  toggleWatch,
  listStaffMembers,
} = require('../controllers/taskController');

const router = express.Router();
router.use(authenticateToken, requireAxymixStaff);

router.get('/staff-members',                         listStaffMembers);
router.get('/',                                      listTasks);
router.post('/',                                     createTask);
router.get('/:taskId',                               getTask);
router.patch('/:taskId',                             updateTask);
router.delete('/:taskId',                            deleteTask);
router.put('/:taskId/assignees',                     updateAssignees);
router.post('/:taskId/comments',                     addComment);
router.patch('/:taskId/comments/:commentId',         editComment);
router.delete('/:taskId/comments/:commentId',        deleteComment);
router.post('/:taskId/files',                        taskUpload.single('file'), uploadFile);
router.delete('/:taskId/files/:fileId',              deleteFile);
router.get('/:taskId/files/:fileId/download',        downloadFile);
router.post('/:taskId/watch',                        toggleWatch);

module.exports = router;
