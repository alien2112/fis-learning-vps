/// Complete Example: Notification Screen Implementation
///
/// This file demonstrates a production-ready notification screen
/// with all features: list, real-time updates, filtering, and actions.
///
/// Usage:
/// 1. Copy this to your Flutter project
/// 2. Update imports to match your project structure
/// 3. Customize colors/fonts to match your design
/// 4. Add to your routes/navigation

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
// import 'providers/notification_provider.dart';  // Update path
// import 'models/notification.dart';              // Update path
// import 'widgets/notification_list.dart';         // Update path
// import 'widgets/unread_badge.dart';              // Update path

/// Main Notifications Screen
class NotificationScreen extends StatefulWidget {
  const NotificationScreen({Key? key}) : super(key: key);

  @override
  State<NotificationScreen> createState() => _NotificationScreenState();
}

class _NotificationScreenState extends State<NotificationScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  bool _isRefreshing = false;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);

    // Load initial data
    Future.microtask(() {
      final provider = context.read<NotificationProvider>();
      provider.fetchNotifications();
      provider.fetchUnreadCount();
    });
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _refreshNotifications() async {
    setState(() => _isRefreshing = true);
    try {
      await context.read<NotificationProvider>().fetchNotifications();
      await context.read<NotificationProvider>().fetchUnreadCount();
    } finally {
      setState(() => _isRefreshing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: _buildAppBar(),
      body: _buildBody(),
    );
  }

  /// Build AppBar with tabs and connection indicator
  PreferredSizeWidget _buildAppBar() {
    return AppBar(
      title: const Text('Notifications'),
      elevation: 0,
      bottom: TabBar(
        controller: _tabController,
        tabs: const [
          Tab(text: 'All'),
          Tab(text: 'Unread'),
          Tab(text: 'Archived'),
        ],
      ),
      actions: [
        // Connection indicator
        Consumer<NotificationProvider>(
          builder: (context, provider, _) => Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
            child: Row(
              children: [
                Container(
                  width: 8,
                  height: 8,
                  decoration: BoxDecoration(
                    color: provider.isSocketConnected ? Colors.green : Colors.orange,
                    borderRadius: BorderRadius.circular(4),
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  provider.isSocketConnected ? 'Connected' : 'Connecting...',
                  style: TextStyle(
                    fontSize: 12,
                    color: Colors.white70,
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  /// Build main content
  Widget _buildBody() {
    return Consumer<NotificationProvider>(
      builder: (context, provider, _) {
        return RefreshIndicator(
          onRefresh: _refreshNotifications,
          child: TabBarView(
            controller: _tabController,
            children: [
              // All notifications
              _buildNotificationList(provider, null),
              // Unread notifications
              _buildNotificationList(provider, false),
              // Archived notifications
              _buildNotificationList(provider, true),
            ],
          ),
        );
      },
    );
  }

  /// Build notification list for a category
  Widget _buildNotificationList(
    NotificationProvider provider,
    bool? isRead,
  ) {
    final notifications = provider.notifications.where((n) {
      if (isRead == null) return true; // All notifications
      if (isRead == false) return !n.isRead; // Unread
      return n.isArchived; // Archived
    }).toList();

    if (provider.isLoading && notifications.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }

    if (notifications.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.inbox,
              size: 64,
              color: Colors.grey[400],
            ),
            const SizedBox(height: 16),
            Text(
              'No notifications',
              style: TextStyle(
                fontSize: 16,
                color: Colors.grey[600],
              ),
            ),
          ],
        ),
      );
    }

    return ListView.builder(
      itemCount: notifications.length + (provider.isLoading ? 1 : 0),
      itemBuilder: (context, index) {
        if (index == notifications.length) {
          return const Center(
            child: Padding(
              padding: EdgeInsets.all(16),
              child: CircularProgressIndicator(),
            ),
          );
        }

        final notification = notifications[index];
        return NotificationCard(
          notification: notification,
          onTap: () => _handleNotificationTap(context, provider, notification),
          onMarkAsRead: () => provider.markAsRead(notification.id),
          onDelete: () => provider.deleteNotification(notification.id),
        );
      },
    );
  }

  /// Handle notification tap
  Future<void> _handleNotificationTap(
    BuildContext context,
    NotificationProvider provider,
    AppNotification notification,
  ) async {
    // Mark as read if not already
    if (!notification.isRead) {
      await provider.markAsRead(notification.id);
    }

    // Handle action URL if present
    if (notification.actionUrl != null) {
      // Navigate based on action URL
      _navigateToAction(context, notification);
    } else {
      // Show details dialog
      _showNotificationDetails(context, notification);
    }
  }

  /// Navigate based on notification action
  void _navigateToAction(BuildContext context, AppNotification notification) {
    // Example implementation
    final route = notification.actionUrl ?? '/';
    Navigator.of(context).pushNamed(
      route,
      arguments: notification.actionData,
    );
  }

  /// Show notification details dialog
  void _showNotificationDetails(
    BuildContext context,
    AppNotification notification,
  ) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(notification.title),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(notification.message),
            const SizedBox(height: 16),
            Text(
              'Type: ${notification.getTypeLabel()}',
              style: const TextStyle(fontSize: 12, color: Colors.grey),
            ),
            const SizedBox(height: 8),
            Text(
              'Time: ${_formatDateTime(notification.createdAt)}',
              style: const TextStyle(fontSize: 12, color: Colors.grey),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  String _formatDateTime(DateTime dateTime) {
    final now = DateTime.now();
    final difference = now.difference(dateTime);

    if (difference.inSeconds < 60) {
      return 'Just now';
    } else if (difference.inMinutes < 60) {
      return '${difference.inMinutes} minutes ago';
    } else if (difference.inHours < 24) {
      return '${difference.inHours} hours ago';
    } else if (difference.inDays < 7) {
      return '${difference.inDays} days ago';
    } else {
      return '${dateTime.month}/${dateTime.day}/${dateTime.year}';
    }
  }
}

/// Notification Card Widget
class NotificationCard extends StatelessWidget {
  final AppNotification notification;
  final VoidCallback? onTap;
  final VoidCallback? onMarkAsRead;
  final VoidCallback? onDelete;

  const NotificationCard({
    Key? key,
    required this.notification,
    this.onTap,
    this.onMarkAsRead,
    this.onDelete,
  }) : super(key: key);

  @override
  Widget build(BuildContext context) {
    final color = _getPriorityColor();

    return Dismissible(
      key: Key(notification.id),
      direction: DismissDirection.endToStart,
      background: Container(
        alignment: Alignment.centerRight,
        padding: const EdgeInsets.only(right: 20),
        color: Colors.red,
        child: const Icon(Icons.delete, color: Colors.white),
      ),
      onDismissed: (_) => onDelete?.call(),
      child: Container(
        margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          border: Border(
            left: BorderSide(
              color: color,
              width: notification.isRead ? 2 : 4,
            ),
          ),
          borderRadius: BorderRadius.circular(8),
          color: notification.isRead
              ? Colors.grey[50]
              : Colors.blue[50],
          boxShadow: [
            if (!notification.isRead)
              BoxShadow(
                color: Colors.blue.withOpacity(0.3),
                blurRadius: 4,
                offset: const Offset(0, 2),
              ),
          ],
        ),
        child: ListTile(
          contentPadding: const EdgeInsets.symmetric(
            horizontal: 16,
            vertical: 12,
          ),
          leading: Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
              color: color.withOpacity(0.2),
              borderRadius: BorderRadius.circular(24),
            ),
            child: Center(
              child: Text(
                notification.getIcon(),
                style: const TextStyle(fontSize: 24),
              ),
            ),
          ),
          title: Text(
            notification.title,
            style: TextStyle(
              fontWeight: notification.isRead
                  ? FontWeight.normal
                  : FontWeight.bold,
              fontSize: 15,
            ),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
          subtitle: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              const SizedBox(height: 4),
              Text(
                notification.message,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: Colors.grey[700],
                  fontSize: 13,
                ),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Text(
                    notification.getTypeLabel(),
                    style: TextStyle(
                      fontSize: 11,
                      color: Colors.grey[600],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Text(
                    _formatTime(notification.createdAt),
                    style: TextStyle(
                      fontSize: 11,
                      color: Colors.grey[500],
                    ),
                  ),
                ],
              ),
            ],
          ),
          trailing: notification.isRead
              ? null
              : Container(
                  width: 12,
                  height: 12,
                  decoration: BoxDecoration(
                    color: color,
                    shape: BoxShape.circle,
                  ),
                ),
          onTap: () {
            onTap?.call();
          },
          onLongPress: () {
            _showContextMenu(context);
          },
        ),
      ),
    );
  }

  /// Show context menu on long press
  void _showContextMenu(BuildContext context) {
    showModalBottomSheet(
      context: context,
      builder: (context) => Container(
        padding: const EdgeInsets.symmetric(vertical: 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (!notification.isRead)
              ListTile(
                leading: const Icon(Icons.done),
                title: const Text('Mark as read'),
                onTap: () {
                  Navigator.pop(context);
                  onMarkAsRead?.call();
                },
              ),
            ListTile(
              leading: const Icon(Icons.delete, color: Colors.red),
              title: const Text('Delete', style: TextStyle(color: Colors.red)),
              onTap: () {
                Navigator.pop(context);
                onDelete?.call();
              },
            ),
            const Divider(height: 1),
            ListTile(
              leading: const Icon(Icons.close),
              title: const Text('Cancel'),
              onTap: () => Navigator.pop(context),
            ),
          ],
        ),
      ),
    );
  }

  Color _getPriorityColor() {
    switch (notification.priority.toString().split('.').last) {
      case 'urgent':
        return Colors.red;
      case 'high':
        return Colors.orange;
      case 'normal':
        return Colors.blue;
      case 'low':
      default:
        return Colors.grey;
    }
  }

  String _formatTime(DateTime dateTime) {
    final now = DateTime.now();
    final difference = now.difference(dateTime);

    if (difference.inSeconds < 60) {
      return 'just now';
    } else if (difference.inMinutes < 60) {
      return '${difference.inMinutes}m';
    } else if (difference.inHours < 24) {
      return '${difference.inHours}h';
    } else if (difference.inDays < 7) {
      return '${difference.inDays}d';
    } else {
      return '${dateTime.month}/${dateTime.day}';
    }
  }
}

/// Notification Preferences Screen
class NotificationPreferencesScreen extends StatefulWidget {
  const NotificationPreferencesScreen({Key? key}) : super(key: key);

  @override
  State<NotificationPreferencesScreen> createState() =>
      _NotificationPreferencesScreenState();
}

class _NotificationPreferencesScreenState
    extends State<NotificationPreferencesScreen> {
  late Map<String, dynamic> _preferences;
  bool _isLoading = true;
  bool _isSaving = false;

  @override
  void initState() {
    super.initState();
    _loadPreferences();
  }

  Future<void> _loadPreferences() async {
    try {
      // Implement loading preferences from your service
      // final prefs = await notificationService.getPreferences();
      // setState(() {
      //   _preferences = prefs;
      //   _isLoading = false;
      // });
    } catch (e) {
      print('Error loading preferences: $e');
    }
  }

  Future<void> _savePreferences() async {
    setState(() => _isSaving = true);
    try {
      // Implement saving preferences
      // await notificationService.updatePreferences(_preferences);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Preferences saved')),
      );
    } catch (e) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Error: $e')),
      );
    } finally {
      setState(() => _isSaving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_isLoading) {
      return const Scaffold(
        body: Center(child: CircularProgressIndicator()),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: const Text('Notification Preferences'),
        actions: [
          if (_isSaving)
            const Center(
              child: Padding(
                padding: EdgeInsets.all(16),
                child: SizedBox(
                  width: 20,
                  height: 20,
                  child: CircularProgressIndicator(strokeWidth: 2),
                ),
              ),
            )
          else
            TextButton(
              onPressed: _savePreferences,
              child: const Text('Save'),
            ),
        ],
      ),
      body: SingleChildScrollView(
        child: Column(
          children: [
            SwitchListTile(
              title: const Text('Enable Notifications'),
              subtitle: const Text('Show all notifications'),
              value: _preferences['notifications_enabled'] ?? true,
              onChanged: (value) {
                setState(() => _preferences['notifications_enabled'] = value);
              },
            ),
            const Divider(),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Quiet Hours',
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 16),
                  SwitchListTile(
                    title: const Text('Enable Quiet Hours'),
                    value: _preferences['quiet_hours_enabled'] ?? false,
                    onChanged: (value) {
                      setState(
                        () => _preferences['quiet_hours_enabled'] = value,
                      );
                    },
                  ),
                  if (_preferences['quiet_hours_enabled'] == true)
                    Column(
                      children: [
                        ListTile(
                          title: const Text('Start Time'),
                          trailing: Text(
                            _preferences['quiet_hours_start'] ?? '22:00',
                          ),
                          onTap: () {
                            // Show time picker
                          },
                        ),
                        ListTile(
                          title: const Text('End Time'),
                          trailing: Text(
                            _preferences['quiet_hours_end'] ?? '07:00',
                          ),
                          onTap: () {
                            // Show time picker
                          },
                        ),
                      ],
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ============================================================================
// PROVIDER STUB - Implement this based on the full guide
// ============================================================================

/// Notification Provider (stub - implement fully in your app)
class NotificationProvider extends ChangeNotifier {
  List<AppNotification> notifications = [];
  int unreadCount = 0;
  bool isLoading = false;
  bool isSocketConnected = false;

  Future<void> fetchNotifications() async {
    // Implement
  }

  Future<void> fetchUnreadCount() async {
    // Implement
  }

  Future<void> markAsRead(String id) async {
    // Implement
  }

  Future<void> deleteNotification(String id) async {
    // Implement
  }

  void initializeSocket(
    {required String authToken, required String userId}) {
    // Implement
  }
}

// ============================================================================
// MODEL STUB - Use the full AppNotification model from the guide
// ============================================================================

class AppNotification {
  final String id;
  final String userId;
  final String title;
  final String message;
  final String type;
  final String priority;
  final bool isRead;
  final bool isArchived;
  final DateTime createdAt;
  final String? actionUrl;
  final Map<String, dynamic>? actionData;

  AppNotification({
    required this.id,
    required this.userId,
    required this.title,
    required this.message,
    this.type = 'system_announcement',
    this.priority = 'normal',
    this.isRead = false,
    this.isArchived = false,
    required this.createdAt,
    this.actionUrl,
    this.actionData,
  });

  String getIcon() => '📬';
  String getTypeLabel() => type;
}
